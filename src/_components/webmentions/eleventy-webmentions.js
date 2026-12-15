/**
 * 11ty plugin: adds `webmentions` to each page's data
 *
 * Fetches the site's webmentions from webmention.io at build time, using
 * @chrisburnell/eleventy-cache-webmentions, and groups the ones for each page
 * by type. Pages without any get `undefined`. They are rendered by
 * src/_includes/partials/webmentions.html, with styles in webmentions.css.
 *
 * Mentions of a page's `oldUrl` addresses are included too.
 *
 * Requires WEBMENTION_IO_TOKEN in `.env` (https://webmention.io/settings).
 * Without it, or if webmention.io is unavailable, the site still builds.
 */
import { defaults, getPublished, getSource, getType, getWebmentions } from '@chrisburnell/eleventy-cache-webmentions';
import site from '../../_data/site.json' with { type: 'json' };

const MAX_TEXT_LENGTH = 500;

// In display order. Anything not listed, such as `mention-of`, counts as a mention.
const GROUPS = [
  { type: 'like-of', one: 'like', many: 'likes' },
  { type: 'repost-of', one: 'repost', many: 'reposts' },
  { type: 'bookmark-of', one: 'bookmark', many: 'bookmarks' },
  { type: 'in-reply-to', one: 'reply', many: 'replies', showText: true },
  { type: 'mention-of', one: 'mention', many: 'mentions', showText: true },
];

/** Webmentions come from strangers, so only let web addresses through (no `javascript:` links). */
function webUrl(value) {
  const url = URL.parse(value);
  return url && /^https?:$/.test(url.protocol) ? url.href : undefined;
}

function truncate(text = '') {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > MAX_TEXT_LENGTH ? `${clean.slice(0, MAX_TEXT_LENGTH).trimEnd()}…` : clean;
}

/** Reduces a webmention to the plain values the partial needs, or null if it has no usable link. */
function toItem(mention) {
  const url = webUrl(mention.url) ?? webUrl(getSource(mention));
  if (!url) return null;

  const published = getPublished(mention);
  return {
    url,
    name: mention.author?.name?.trim() || new URL(url).hostname,
    photo: webUrl(mention.author?.photo),
    date: Number.isNaN(Date.parse(published)) ? mention['wm-received'] : published,
    // Plain text only, which the template escapes.
    text: truncate(mention.content?.text),
  };
}

export function groupWebmentions(mentions) {
  const visible = mentions.filter((mention) => !mention['wm-private']);
  // The same source can mention both the old and the new address of a page.
  const unique = [...new Map(visible.map((mention) => [getSource(mention), mention])).values()];
  const byType = Object.groupBy(unique, (mention) =>
    GROUPS.some(({ type }) => type === getType(mention)) ? getType(mention) : 'mention-of',
  );

  const groups = GROUPS.flatMap(({ type, one, many, showText = false }) => {
    const items = (byType[type] ?? []).map(toItem).filter(Boolean);
    return items.length ? [{ title: `${items.length} ${items.length === 1 ? one : many}`, showText, items }] : [];
  });
  return groups.length ? groups : undefined;
}

export default function webmentionsPlugin(eleventyConfig) {
  const token = process.env.WEBMENTION_IO_TOKEN;
  if (!token) {
    console.warn('[webmentions] WEBMENTION_IO_TOKEN is missing from .env. Building without webmentions.');
    return;
  }

  const options = {
    ...defaults, // getWebmentions doesn't apply these itself
    domain: site.url,
    feed: `https://webmention.io/api/mentions.jf2?domain=${new URL(site.url).hostname}&token=${token}`,
    key: 'children',
  };

  eleventyConfig.addGlobalData('eleventyComputed.webmentions', () => async (data) => {
    const paths = [data.page.url, data.oldUrl].flat().filter(Boolean);
    // The package stores every address with a trailing slash.
    const found = await Promise.all(paths.map((path) => getWebmentions(options, path.replace(/\/?$/, '/'))));
    return groupWebmentions(found.flat());
  });
}
