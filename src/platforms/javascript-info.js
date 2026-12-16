/**
 * Learn Visual platform: javascript.info (The Modern JavaScript Tutorial) and its translations.
 * Verified against a public chapter.
 */
AV.registerPlatform({
  id: 'javascript-info',
  name: 'javascript.info',
  hosts: ['javascript.info', '*.javascript.info'],
  container: ['article.formatted'],
  title: ['.main__header h1', 'main h1'],
  skip: '.code-example__codebox-toolbar, .toolbar, .main__anchor',
  callout: '.important',
});
