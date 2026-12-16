/**
 * Learn Visual platform: Educative course lessons (text-based, read in the browser), Answers and blog.
 * Lessons need a session: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'educative',
  name: 'Educative',
  hosts: ['www.educative.io'],
  // Lessons sit one level below the course page, which is a catalogue entry. Answers and blog
  // posts are standalone articles.
  path: /^\/((courses|module|path)\/[^/]+\/[^/]+|answers\/[^/]+|blog\/[^/]+)/,
  container: ['[class*="ArticleContent"]', '[class*="lesson-content"]', '.ed-grid-main article', 'article'],
  skip: '[class*="Quiz"], [class*="CodeRunner"] [class*="toolbar"]',
  callout: '[class*="Callout"], [class*="callout"]',
});
