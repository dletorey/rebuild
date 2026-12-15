/**
 * 11ty plugin: {% setlists setlists %}
 *
 * Takes the `setlists` list from a page's front matter, fetches each one from
 * the setlist.fm API at build time, and outputs a <details> block per artist.
 * No client-side JavaScript is needed and the key never reaches the browser.
 * Styles live in src/_includes/css/setlists.css.
 *
 * Front matter (`artist` and `note` are optional):
 *   setlists:
 *     - url: https://www.setlist.fm/setlist/yard-act/2026/…-4b497ff6.html
 *       artist: "Yard Act"
 *       note: "Some songs are missing."
 * The older `- yardAct: https://…` form works too.
 *
 * Requires SETLISTFM_API_KEY in `.env` (https://www.setlist.fm/settings/api).
 * Without it, or if setlist.fm is unavailable, pages link to setlist.fm instead.
 * Set lists with no songs are left off the page.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { AssetCache } from '@11ty/eleventy-fetch';

const ENDPOINT = 'https://api.setlist.fm/rest/1.0/setlist/';
const CACHE_DURATION = '1d';
const REQUEST_GAP = 600; // ms between requests, as setlist.fm limits requests per second
const REQUEST_TIMEOUT = 15_000;

/** Turns one front matter entry, in either form, into { id, url, artist, slugName, note }. */
export function parseEntry(entry) {
  const value = typeof entry === 'string' ? entry : (entry?.url ?? Object.values(entry ?? {})[0]);
  if (!value) return null; // a placeholder, such as `- kneecap:`, waiting for its URL

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`setlists: "${value}" is not a valid URL.`);
  }

  const match = url.pathname.match(/^\/setlist\/([^/]+)\/\d+\/[^/]*-([\da-f]+)\.html$/);
  if (!/(^|\.)setlist\.fm$/.test(url.hostname) || !match) {
    throw new Error(
      `setlists: expected a URL like https://www.setlist.fm/setlist/ARTIST/2026/VENUE-4b497ff6.html, got "${value}".`,
    );
  }

  const [, slug, id] = match;
  return {
    id,
    url: `https://www.setlist.fm${url.pathname}`,
    artist: entry?.url ? entry.artist : undefined,
    // Only used when there is no `artist` and the API gave us no name.
    slugName: slug.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()),
    note: entry?.url ? entry.note : undefined,
  };
}

// Requests run one at a time, and pages that share a set list share one request.
let queue = Promise.resolve();
const inFlight = new Map();

function getSetlist(id, apiKey) {
  if (!inFlight.has(id)) {
    const request = loadSetlist(id, apiKey);
    inFlight.set(id, request);
    // Forget it once settled, so `--serve` picks up changes when the cache expires.
    const forget = () => inFlight.delete(id);
    request.then(forget, forget);
  }
  return inFlight.get(id);
}

async function loadSetlist(id, apiKey) {
  const cache = new AssetCache(`setlistfm-setlist-${id}`);
  if (cache.isCacheValid(CACHE_DURATION)) return cache.getCachedValue();

  try {
    if (!apiKey) throw new Error('SETLISTFM_API_KEY is missing from .env');

    const request = queue.then(() => fetchSetlist(id, apiKey));
    queue = request.catch(() => {}).then(() => sleep(REQUEST_GAP));
    const data = await request;
    await cache.save(data, 'json');
    return data;
  } catch (error) {
    // An out-of-date set list is better than none.
    if (cache.isCacheValid('*')) return cache.getCachedValue();
    throw error;
  }
}

async function fetchSetlist(id, apiKey) {
  const response = await fetch(ENDPOINT + id, {
    headers: { Accept: 'application/json', 'x-api-key': apiKey },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });
  if (!response.ok) throw new Error(`setlist.fm request failed (HTTP ${response.status})`);
  return response.json();
}

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function renderSong(song) {
  const notes = [
    song.cover?.name && `${song.cover.name} song`,
    song.with?.name && `with ${song.with.name}`,
    song.tape && 'tape',
    song.info,
  ].filter(Boolean);
  const name = song.name || 'Unknown song';
  return `<li>${escapeHtml(notes.length ? `${name} (${notes.join(', ')})` : name)}</li>`;
}

function setLabel(set, encoreCount) {
  if (set.name) return set.name.replace(/:\s*$/, '');
  if (!set.encore) return '';
  return encoreCount > 1 ? `Encore ${set.encore}` : 'Encore';
}

/** Renders each set or encore as its own list, with numbering that carries on between them. */
function renderSets(sets) {
  const encoreCount = sets.filter((set) => set.encore).length;
  let start = 1;
  return sets.flatMap((set) => {
    const label = setLabel(set, encoreCount);
    const list = `<ol${start > 1 ? ` start="${start}"` : ''}>${set.song.map(renderSong).join('')}</ol>`;
    start += set.song.length;
    return label ? [`<h3>${escapeHtml(label)}</h3>`, list] : [list];
  });
}

function renderEntry(entry, data) {
  const artist = escapeHtml(entry.artist || data?.artist?.name || entry.slugName);
  // The API terms require a link to the `url` it returns.
  const url = escapeHtml(data?.url || entry.url);
  // The API nests sets in `sets.set`, although its docs show a top-level `set`.
  const sets = (data?.sets?.set ?? data?.set ?? []).filter((set) => set.song?.length);

  // Without data we can't tell whether there are songs, so link to setlist.fm.
  if (!data) return `<p><a href="${url}">${artist} set list on setlist.fm</a></p>`;
  if (!sets.length) return ''; // no songs logged, so leave it off the page

  return [
    '<details>',
    `<summary>${artist} <small>Warning contains spoilers</small></summary>`,
    ...(entry.note ? [`<p>${escapeHtml(entry.note)}</p>`] : []),
    ...renderSets(sets),
    `<p><a href="${url}">${artist} set list on setlist.fm</a></p>`,
    '</details>',
  ].join('\n');
}

export default function setlistsPlugin(eleventyConfig) {
  let warned = new Set();
  eleventyConfig.on('eleventy.before', () => {
    warned = new Set();
  });

  // Usage: {% setlists setlists %}
  eleventyConfig.addAsyncShortcode('setlists', async (value) => {
    const entries = [value ?? []].flat().map(parseEntry).filter(Boolean);
    if (!entries.length) return '';

    const rendered = await Promise.all(
      entries.map(async (entry) => {
        const data = await getSetlist(entry.id, process.env.SETLISTFM_API_KEY).catch((error) => {
          // Say each problem once per build, not once per set list.
          if (!warned.has(error.message)) {
            warned.add(error.message);
            console.warn(`[setlists] ${error.message}. Linking to setlist.fm instead (first seen: ${entry.url}).`);
          }
        });
        return renderEntry(entry, data);
      }),
    );

    const blocks = rendered.filter(Boolean);
    if (!blocks.length) return '';

    return [
      '<section class="setlists">',
      `<h2>Set list${blocks.length > 1 ? 's' : ''}</h2>`,
      ...blocks,
      '</section>',
    ].join('\n');
  });
}
