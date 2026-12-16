const ignore = ['posts'];

const tagCloudIndex = (posts = []) => {
  if (!posts.length) throw new Error('[@tagCloudIndex]: Invalid collection passed, no items');

  const tagMap = new Map();

  for (const post of posts) {
    post.data.tags?.forEach(tag => tagMap.set(tag, (tagMap.get(tag) || 0) + 1));
  }

  for (const tag of ignore) tagMap.delete(tag);

  return [...tagMap]
    .map(([tagName, tagAmount]) => ({ tagName, tagAmount }))
    .sort((a, b) => a.tagName.localeCompare(b.tagName, 'en', { sensitivity: 'base', numeric: true }));
};

export { tagCloudIndex };