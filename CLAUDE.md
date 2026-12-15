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

API responses are cached for 1 day in `.cache/` (gitignored).

## Architecture

- `eleventy.config.js`: filters, plugins, Markdown options and collections. Input is `src/`, output is `public/`. `src/images` is copied through.
- `src/<section>/**/*.md`: posts. Each section (`books`, `food`, `music`, `tech`, `thoughts`, `travel`) has a `<section>.json` setting the post layout, a collection globbed in the config, and a paginated landing page `src/<section>.md`. A new section needs all three, plus an entry in `src/_data/navigation.json`.
- `src/_includes/layouts/`: `base.html` is extended by `post.html` (posts and simple pages), `landing.html` (paginated lists and tag pages) and `links.html` (links page and change log, switched on `pageName`).
- `src/_includes/partials/`: Nunjucks includes. `.html` files are processed as Nunjucks.
- `src/_components/`: local Eleventy plugins that register async shortcodes (below). WebC is configured, but the only component, `flickr.webc`, is an unused stub.
- `src/_data/`: global data. `helpers.js` provides nav active state; `changes.json` feeds the change log.
- `src/filters/`: date, array and Markdown filters, registered in the config.
- Generated files: `src/_redirects.html` → `/_redirects` (Netlify), `src/rss.html` → `/feed.xml`, `src/humans.html` → `/humans.txt`, `src/httpstatuses/*.md` → `/404.html` etc.

### Shortcodes

Both fetch at build time and output static HTML with no client-side JS. `post.html` calls them automatically from front matter.

- `{% flickrAlbum album %}`: gallery from a Flickr album URL (`/albums/`, `/sets/` or `/gp/` short links). For extra albums in a post, add another front matter key and call the shortcode in the body (see `mexico-day-7.md`).
- `{% setlists setlists %}`: a `<details>` per artist. Set lists with no songs are omitted.

### CSS

Files in `src/_includes/css/` are concatenated, minified and inlined into every page by `partials/styles.html`; there are no external stylesheets. Add a new file to that partial. `setlists.css` and `flickr-album.css` are only included on pages that need them.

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
oldUrl: /posts/old-path/ # optional, string or list; creates a 301
---
```

- Keep dates quoted: the date filters use `DateTime.fromISO`, which needs a string, not a YAML date.
- Older posts use `- artistName: https://…` for set lists. It still works, but prefer the `url` form.
- Markdown has `breaks: true`, so single newlines become `<br>`. Raw HTML and Nunjucks work in posts.
- Future-dated posts are published straight away; there is no draft or scheduling logic.
- Pages that aren't posts need `eleventyExcludeFromCollections: true`.

## Change log

Site changes are recorded by appending an entry to the end of `src/_data/changes.json` (`date`, `pr`, `preview`, `changes`; items may use inline Markdown). `pr` and `preview` are the pull request number, used for the GitHub and Netlify preview links.

## Gotchas

- `oldUrl` is case-sensitive: `oldURL` is silently ignored and creates no redirect.
- Collections are sorted by `displayOrder`, which no post sets. Newest-first order is a side effect of the comparator always returning `-1`, so take care when changing `sortByDisplayOrder`.
- `olderThan(date, days)` returns true when the date is _newer_ than that many days.
- `src/robots.txt` is not output: `.txt` is neither a template format nor passed through.
- Directory data files can add tags to every post below them: `se-asia.11tydata.js` adds "South East Asia" and `costa-rica.11tydata.js` adds "Costa Rica". These are added to the front matter tags without removing duplicates, so do not repeat them in a post or the tag shows twice. The other `*.11tydata.js` files (books, Thailand, Vietnam, Cambodia) are entirely commented out and have no effect.
