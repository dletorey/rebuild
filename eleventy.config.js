import rssPlugin from '@11ty/eleventy-plugin-rss';
import pluginWebc from "@11ty/eleventy-plugin-webc";
import { RenderPlugin } from "@11ty/eleventy";
import CleanCSS from "clean-css";
import markdownIt from 'markdown-it';

// Filters
import { dateFilter, w3DateFilter, olderThan } from './src/filters/date-filters.js';
import { filterByKey } from './src/filters/array-filters.js';
import { mdLine, mdBlock } from './src/filters/markdown-filters.js';
import { pageNav } from './src/filters/page-nav.js';
import { tagCloudIndex } from './src/filters/tag-cloud-index.js'
import 'dotenv/config'; // loads .env into process.env

// components
import flickrAlbum from './src/_components/flickr-album/eleventy-flickr-album.js';
import setlists from './src/_components/setlists/eleventy-setlists.js';
import webmentions from './src/_components/webmentions/eleventy-webmentions.js';

export default function (eleventyConfig) {
	// Add filters
	eleventyConfig.addFilter('dateFilter', dateFilter);
	eleventyConfig.addFilter('w3DateFilter', w3DateFilter);
	eleventyConfig.addFilter('olderThan', olderThan);
	eleventyConfig.addFilter('filterByKey', filterByKey);
	eleventyConfig.addFilter('mdLine', mdLine);
	eleventyConfig.addFilter('mdBlock', mdBlock);
	eleventyConfig.addFilter('tagCloudIndex', tagCloudIndex);
	eleventyConfig.addFilter('pageNav', pageNav);
	eleventyConfig.addFilter("cssmin", function (code) {
		return new CleanCSS({}).minify(code).styles;
	});
	eleventyConfig.addFilter('is_string', function(obj) {
    return typeof obj == 'string'
  })
	// set directories
	eleventyConfig.setInputDirectory('src');
	eleventyConfig.setOutputDirectory('public');
  // Set directories to pass through to the dist folder
  eleventyConfig.addPassthroughCopy('src/images');
  eleventyConfig.addPassthroughCopy('src/files');

	// Plugins
	eleventyConfig.addPlugin(rssPlugin);
	eleventyConfig.addPlugin(RenderPlugin);
	eleventyConfig.addPlugin(pluginWebc, {
		components: "src/_components/**/*.webc"
	});
	eleventyConfig.addPlugin(flickrAlbum);
	eleventyConfig.addPlugin(setlists);
	eleventyConfig.addPlugin(webmentions);
	// markdownIt settings
	let options = {
		html: true,
		breaks: true,
	};
	eleventyConfig.setLibrary("md", markdownIt(options));

	// Returns post folders items, sorted by display order
	eleventyConfig.addCollection('books', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/books/**/*.md')]);
	});
	eleventyConfig.addCollection('food', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/food/**/*.md')]);
	});
	eleventyConfig.addCollection('music', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/music/**/*.md')]);
	});
	eleventyConfig.addCollection('tech', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/tech/**/*.md')]);
	});
	eleventyConfig.addCollection('thoughts', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/thoughts/**/*.md')]);
	});
	eleventyConfig.addCollection('travel', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/travel/**/*.md')]);
	});
	eleventyConfig.addCollection('allPosts', (collection) => {
		return sortByDisplayOrder([...collection.getFilteredByGlob('./src/**/*.md')]);
	});
}

export const config = {
	markdownTemplateEngine: 'njk',
	htmlTemplateEngine: 'njk',
};

/**
 * Takes a collection and returns it back in display order
 *
 * @param {Array} collection The 11ty collection
 * @returns {Array} the sorted collection
 */
function sortByDisplayOrder(collection) {
	return collection.sort((a, b) =>
		Number(a.data.displayOrder) > Number(b.data.displayOrder) ? 1 : -1,
	);
}