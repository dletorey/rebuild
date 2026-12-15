/**
 * Netlify build plugin: keeps Eleventy Fetch's `.cache` folder between builds
 *
 * Without it, every build asks setlist.fm, Flickr and webmention.io for
 * everything again, which soon uses up setlist.fm's daily request limit.
 * How long each response is reused for is set where it is fetched.
 *
 * A cache problem is logged and never fails the build.
 */
const CACHE_DIR = '.cache';

export const onPreBuild = async function ({ utils }) {
  try {
    const restored = await utils.cache.restore(CACHE_DIR);
    console.log(restored ? `Restored ${CACHE_DIR} from the last build.` : `No saved ${CACHE_DIR} yet.`);
  } catch (error) {
    console.warn(`Could not restore ${CACHE_DIR}: ${error.message}`);
  }
};

export const onPostBuild = async function ({ utils }) {
  try {
    const saved = await utils.cache.save(CACHE_DIR);
    console.log(saved ? `Saved ${CACHE_DIR} for the next build.` : `No ${CACHE_DIR} to save.`);
  } catch (error) {
    console.warn(`Could not save ${CACHE_DIR}: ${error.message}`);
  }
};
