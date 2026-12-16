/**
 * Learn Visual platform: Dataquest lessons and Dataquest blog tutorials.
 * Lessons need a session: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'dataquest',
  name: 'Dataquest',
  hosts: ['app.dataquest.io'],
  container: ['[class*="lesson-content"]', '[class*="screen-body"]', '[class*="LearnContent"]', 'article'],
  skip: '[class*="instructions-checklist"], [class*="hint"]',
});

// Blog tutorials only: the blog index and category pages are lists of posts, not lessons.
AV.registerPlatform({
  id: 'dataquest-blog',
  name: 'Dataquest blog',
  hosts: ['www.dataquest.io'],
  path: /^\/blog\/(?!category\/|tag\/|page\/)[^/]+\/?$/,
  container: ['article .post-content', 'article .prose', 'article'],
});
