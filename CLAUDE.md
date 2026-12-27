# CLAUDE.md

## Working preferences

- Always use Modern Web Guidance for all HTML, CSS and client-side JS work in this project. It is installed as the `modern-web-guidance` skill (`.agents/skills/modern-web-guidance`, symlinked into `.claude/skills/`). Search and retrieve the relevant guides before writing code.

## Environment

- Use the Node version in `.nvmrc` (v24.14.0). The shell defaults to Node 16, which can't run `npx modern-web-guidance` (it fails with `ERR_UNKNOWN_BUILTIN_MODULE`). Prefix commands with `export PATH="$HOME/.nvm/versions/node/v24.14.0/bin:$PATH"` or run `nvm use` first.

## Project

Source for [letorey.co.uk](https://letorey.co.uk), Dave Letorey's personal blog (music, books, food, tech, travel, thoughts). It is a static Eleventy 4 alpha site (ESM config) using Nunjucks and Markdown, hosted on Netlify. The GitHub repo is `dletorey/rebuild`, although the local folder is `11ty-canary`.

## Commands

- `npm start`: dev server with live reload
- `npm run build`: build to `public/` (gitignored)
- `npx eleventy --dryrun`: check that everything renders without writing files

There are no tests, linter or CI config. Verify changes by building and inspecting the output HTML.

`.env` (gitignored) holds the API keys used at build time:

- `FLICKR_API_KEY`: **the build fails** if it is missing, or if an album can't be fetched and isn't cached.
- `SETLISTFM_API_KEY`: if missing or the API is down, the build warns and links to setlist.fm instead.
- `WEBMENTION_IO_TOKEN`: if missing or webmention.io is down, the site builds without new webmentions.

API responses are cached for 1 day in `.cache/` (gitignored). On Netlify, `plugins/netlify-plugin-eleventy-cache` keeps that folder between builds. Without it, every build requests every set list again and uses up setlist.fm's daily limit (HTTP 429), and the pages fall back to plain links.

## Architecture

- `eleventy.config.js`: filters, plugins, Markdown options and collections. Input is `src/`, output is `public/`. `src/images` is copied through.
- `src/<section>/**/*.md`: posts. Each section (`books`, `food`, `music`, `tech`, `thoughts`, `travel`) has a `<section>.json` setting the post layout, a collection globbed in the config, and a paginated landing page `src/<section>.md`. A new section needs all three, plus an entry in `src/_data/navigation.json`.
- `src/_includes/layouts/`: `base.html` is extended by `post.html` (posts and simple pages), `landing.html` (paginated lists and tag pages) and `links.html` (links page and change log, switched on `pageName`).
- `src/_includes/partials/`: Nunjucks includes. `.html` files are processed as Nunjucks.
- `src/_components/`: local Eleventy plugins that register async shortcodes (below). WebC is configured, but the only component, `flickr.webc`, is an unused stub.
- `src/**/*.11tydata.js`: directory data files that add tags to every post below them (see "Automatic tags").
- `src/tags.md`: generates a `/tags/<slug>/` page for every tag, and also for each section collection.
- `src/_data/`: global data, e.g. `site.json`, `author.json`, `navigation.json`, `footerNav.json` and `links.json` (links page and hidden footer `rel="me"` links). `helpers.js` provides nav active state; `changes.json` feeds the change log. `me.json` is unused.
- `src/filters/`: date, array and Markdown filters, registered in the config.
- Generated files: `src/_redirects.html` → `/_redirects` (Netlify), `src/rss.html` → `/feed.xml`, `src/humans.html` → `/humans.txt`, `src/httpstatuses/*.md` → `/404.html` etc.

### Shortcodes

Both fetch at build time and output static HTML with no client-side JS. `post.html` calls them automatically from front matter.

- `{% flickrAlbum album %}`: gallery from a Flickr album URL (`/albums/`, `/sets/` or `/gp/` short links). For extra albums in a post, add another front matter key and call the shortcode in the body (see `mexico-day-7.md`).
- `{% setlists setlists %}`: a `<details>` per artist. Set lists with no songs are omitted.

### Webmentions

`src/_components/webmentions/eleventy-webmentions.js` fetches mentions from webmention.io with `@chrisburnell/eleventy-cache-webmentions` and adds a computed `webmentions` value to each page: groups of likes, reposts, bookmarks, replies and mentions, or `undefined` if there are none. `post.html` renders it with `partials/webmentions.html`.

- Mentions of a page's `oldUrl` addresses are included. Private mentions are left out.
- Mentions are untrusted input. Text is plain and escaped by Nunjucks, so never pass it to `| safe`; links and photos must be `http(s)`.
- The package's functions are imported directly rather than with `addPlugin`, which would put the API token in the template data. `getWebmentions` doesn't apply the package's `defaults`, so they are spread into the options.
- New mentions only appear after a rebuild.

### Publishing to Mastodon and Bluesky (POSSE)

Posts with `- mastodon: true` or `- bluesky: true` under `social` are published there by [Bridgy](https://brid.gy/about#publishing), with a link back to the post.

1. `partials/syndication.html` adds Bridgy's publish address and the text to post (`title: subTitle – description`) as invisible `<data>` elements. `post.html` marks posts up as an `h-entry`, which Bridgy needs, so keep the microformats classes (`h-entry`, `p-name`, `e-content`, `dt-published`, `u-url`).
2. `plugins/netlify-plugin-posse` (enabled in `netlify.toml`) runs after each production deploy, waits for the page to be live and sends Bridgy a webmention. It does nothing for previews and local builds, and never fails the deploy.
3. The deploy log gives the address of each published copy. Put it in the front matter in place of `true` to show an "Also on" link and stop asking Bridgy.

Bridgy publishes each page address only once and can't edit posts. If a post's address changes while it is still set to `true`, it is published again.

### CSS

Files in `src/_includes/css/` are concatenated, minified and inlined into every page by `partials/styles.html`; there are no external stylesheets. Add a new file to that partial. `setlists.css`, `flickr-album.css` and `webmentions.css` are only included on pages that need them.

Don't use CSS nesting: the `cssmin` filter (clean-css) doesn't understand it and drops or flattens nested rules.

Use the tokens in `variables.css`: Utopia fluid type (`--step-*`) and space (`--sp-*`), and colours as `light-dark(var(--lm-*), var(--dm-*))`. If the gallery column widths in `flickr-album.css` change, update `SIZES` in `eleventy-flickr-album.js` to match.

## Writing posts

The URL follows the file path, e.g. `src/music/live/foo.md` → `/music/live/foo/`. Images go in `src/images/` and are referenced as `/images/…`.

```yaml
---
title: "Alison Moyet"
subTitle: "Cliffs Pavillion, Southend 2026" # optional
description: "Shown on cards and in meta tags."
date: "2026-10-12" # quoted ISO string
updated: "2026-10-14" # optional
tags: ["Alison Moyet", "Southend"] # each tag gets a /tags/<slug>/ page
album: https://www.flickr.com/photos/dletorey/albums/123 # optional
setlists: # optional
  - url: https://www.setlist.fm/setlist/…-7b4842ec.html
    artist: "Alison Moyet" # optional
    note: "Some songs are missing." # optional
tracks: # optional track list
  - artist: "…"
    track: "…"
    time: "…"
social: # optional, publishes to each network; replace `true` with the copy's URL afterwards
  - bluesky: true
  - mastodon: true
oldUrl: /posts/old-path/ # optional, string or list; creates a 301
pageNav: false # optional, hides the "On this page" list of headings
---
```

- `post.html` gives every h2–h6 in the content an `id` (via the `pageNav` filter) and lists them, nested by level, in a collapsed "On this page" `<details>` when there are at least two. Headings from the set list, album and track list partials appear only if they are inside `content`.

- Keep dates quoted: the date filters use `DateTime.fromISO`, which needs a string, not a YAML date.
- Most older posts use `- artistName: https://…` for set lists. It still works, but prefer the `url` form.
- Markdown has `breaks: true`, so single newlines become `<br>`. Raw HTML and Nunjucks work in posts.
- Future-dated posts are published straight away; there is no draft or scheduling logic.
- Pages that aren't posts need `eleventyExcludeFromCollections: true`.

### Automatic tags

Posts in these folders get tags from directory data files, in addition to their own:

| Folder | Tag |
| --- | --- |
| `src/books/` | Book |
| `src/books/fiction/` | Fiction |
| `src/books/autobiographies/` | Autobiography |
| `src/books/non-fiction/` | Non-Fiction |
| `src/travel/se-asia/` | South East Asia |
| `src/travel/central-america/costa-rica/` | Costa Rica |

- Don't repeat these in a post's front matter: duplicates aren't removed, so the tag shows twice.
- The file must be named exactly after its folder (`fiction/fiction.11tydata.js`), or Eleventy ignores it.
- The Thailand, Vietnam and Cambodia files are commented out, so those posts set their country tag themselves.

## Change log

Site changes are recorded by appending an entry to the end of `src/_data/changes.json` (`date`, `pr`, `preview`, `changes`; items may use inline Markdown). `pr` and `preview` are the pull request number, used for the GitHub and Netlify preview links.

## Gotchas

- **Never tag a post "Books", "Food", "Music", "Tech", "Thoughts" or "Travel"**. `src/tags.md` already makes a page at that URL from the section collection, so the build fails with an output conflict. (Exact lowercase builds, but the tag page then lists the section collection.) Two tags that differ only in case or punctuation fail the same way.
- `oldUrl` is case-sensitive: `oldURL` is silently ignored and creates no redirect.
- Collections are sorted by `displayOrder`, which no post sets. Newest-first order is a side effect of the comparator always returning `-1`, so take care when changing `sortByDisplayOrder`.
- `olderThan(date, days)` returns true when the date is _newer_ than that many days.
- `src/robots.txt` is not output: `.txt` is neither a template format nor passed through.
- `photo` in front matter sets `og:image` and is output as written, so it needs a full URL, e.g. `https://letorey.co.uk/images/…`.
