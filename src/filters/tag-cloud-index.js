const ignore = ['posts'];

const tagCloudIndex = (posts = []) => {
  if (!posts.length) throw new Error('[@tagCloudIndex]: Invalid collection passed, no items');

  const tagMap = new Map();

  for (const post of posts) {
    // a Set, so a tag repeated within one post only counts once
    for (const tag of new Set(post.data.tags)) {
      tagMap.set(tag, [...(tagMap.get(tag) || []), post.url]);
    }
  }

  for (const tag of ignore) tagMap.delete(tag);

  return [...tagMap]
    .map(([tagName, urls]) => ({
      tagName,
      tagAmount: urls.length,
      // only set when the tag has a single post, so the cloud can link straight to it
      postUrl: urls.length === 1 ? urls[0] : undefined
    }))
    .sort((a, b) => a.tagName.localeCompare(b.tagName, 'en', { sensitivity: 'base', numeric: true }));
};

export { tagCloudIndex };