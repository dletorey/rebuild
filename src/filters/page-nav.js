// Builds an "On this page" list from the h2–h6 headings in rendered HTML.

const HEADING = /<h([2-6])([^>]*)>([\s\S]*?)<\/h\1>/gi;
const ID_ATTR = /\bid\s*=\s*(["']?)([^"'\s>]+)\1/i;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };

const stripTags = (html) => html.replace(/<[^>]*>/g, '').trim();

const slugify = (html) =>
	stripTags(html)
		.replace(/&(#\d+|\w+);/g, (match, name) => ENTITIES[name] ?? ' ')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '') || 'section';

/**
 * Finds the h2–h6 headings in some HTML, giving any heading without an id a unique one.
 *
 * @param {string} html Rendered page content
 * @returns {{ html: string, headings: Array<{ id: string, text: string, level: number, skip: number, children: Array }> }}
 *   The HTML with ids added, and the headings nested under the closest heading before them
 *   with a lower level. `skip` counts heading levels jumped over (h2 → h4 is 1), so the
 *   link can still be indented to match its level. `text` is the heading's HTML with tags
 *   removed, so it is still escaped.
 */
export function pageNav(html) {
	if (typeof html !== 'string') return { html, headings: [] };

	// Collect existing ids first so that generated ones never clash with them.
	const used = new Set([...html.matchAll(/\bid\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]));
	const headings = [];
	// The open headings above the current one, lowest level first.
	const stack = [];

	const output = html.replace(HEADING, (match, level, attrs, inner) => {
		const text = stripTags(inner);
		if (!text) return match;

		let id = attrs.match(ID_ATTR)?.[2];
		if (!id) {
			const base = slugify(inner);
			id = base;
			for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
			used.add(id);
			attrs = ` id="${id}"${attrs}`;
		}

		const item = { id, text, level: Number(level), children: [] };
		while (stack.length && stack.at(-1).level >= item.level) stack.pop();
		const parent = stack.at(-1);
		item.skip = item.level - (parent ? parent.level : 1) - 1;
		(parent ? parent.children : headings).push(item);
		stack.push(item);
		return `<h${level}${attrs}>${inner}</h${level}>`;
	});

	return { html: output, headings };
}
