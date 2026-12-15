/**
 * Netlify build plugin: publishes posts to Mastodon and Bluesky with Bridgy
 *
 * Posts with `- mastodon: true` or `- bluesky: true` under `social` in their
 * front matter contain a Bridgy publish address (see
 * src/_includes/partials/syndication.html). After each production deploy, this
 * finds them and asks Bridgy to publish them, by sending it a webmention
 * (https://brid.gy/about#webmentions).
 *
 * Bridgy never publishes the same page address twice, so it is safe to ask again
 * on every deploy. Problems are logged and never fail the deploy.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ENDPOINT = 'https://brid.gy/publish/webmention';
const MARKER = /<data class="bridgy-publish" value="(https:\/\/brid\.gy\/publish\/(mastodon|bluesky))">/g;
const LIVE_ATTEMPTS = 12;
const LIVE_DELAY = 5_000;

/** Finds the pages in the built site that ask to be published. */
async function findRequests(publishDir, siteUrl) {
  const requests = [];
  const files = await readdir(publishDir, { recursive: true });
  for (const file of files.filter((name) => name.endsWith('index.html'))) {
    const html = await readFile(join(publishDir, file), 'utf8');
    const path = file.split(sep).join('/').replace(/index\.html$/, '');
    for (const [, target, network] of html.matchAll(MARKER)) {
      requests.push({ source: new URL(path, siteUrl).href, target, network });
    }
  }
  return requests;
}

/** Bridgy reads the live page, so wait until the new version is being served. */
async function waitUntilLive({ source, target }, delay) {
  for (let attempt = 1; attempt <= LIVE_ATTEMPTS; attempt++) {
    const response = await fetch(source, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (response?.ok && (await response.text()).includes(target)) return;
    if (attempt < LIVE_ATTEMPTS) await sleep(delay);
  }
  throw new Error('the new version of the page is not live yet; the next deploy will try again');
}

async function publish(request, delay) {
  await waitUntilLive(request, delay);
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    body: new URLSearchParams({ source: request.source, target: request.target }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) return { status: 'Published', url: data.url };
  // Bridgy's reply to a repeat request includes the post it made the first time.
  if (data.original) return { status: 'Already published', url: data.original.url };
  throw new Error(data.error?.replace(/<[^>]+>/g, '') ?? `Bridgy returned HTTP ${response.status}`);
}

export const onSuccess = async function ({ constants, utils, delay = LIVE_DELAY }) {
  // Deploy previews, branch deploys and local builds must never post.
  if (process.env.CONTEXT !== 'production' || constants.IS_LOCAL) return;

  const lines = [];
  let failed = 0;
  try {
    // `URL` is the site's main address, set by Netlify.
    for (const request of await findRequests(constants.PUBLISH_DIR, process.env.URL)) {
      const label = `${request.source} on ${request.network}`;
      try {
        const { status, url } = await publish(request, delay);
        lines.push(`${status}: ${label}. In its front matter, under social, set: - ${request.network}: ${url}`);
      } catch (error) {
        failed++;
        lines.push(`Failed: ${label}: ${error.message}`);
      }
    }
  } catch (error) {
    failed++;
    lines.push(`Failed: ${error.message}`);
  }
  if (!lines.length) return;

  const text = lines.join('\n');
  console.log(text);
  utils.status.show({
    title: 'Mastodon and Bluesky',
    summary: failed ? `${failed} of ${lines.length} failed` : `${lines.length} checked, no problems`,
    text,
  });
};
