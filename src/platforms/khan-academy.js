/**
 * Learn Visual platform: Khan Academy articles.
 * Pages are rendered by the app: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'khan-academy',
  name: 'Khan Academy',
  hosts: ['www.khanacademy.org'],
  path: /\/(a|v)\/[^/]+$/,
  container: ['[data-testid="article-renderer"]', '[data-test-id="article-renderer"]', '.perseus-article', '.perseus-renderer'],
  title: ['[data-testid="content-library-title"]', 'h1'],
  transcript: { cue: '[data-testid="transcript-line"], [class*="transcript"] li' },
  skip: '[class*="perseus-widget"], [data-testid="exercise-footer"]',
});
