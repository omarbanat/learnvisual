/**
 * Learn Visual platform: freeCodeCamp curriculum and freeCodeCamp News tutorials.
 * Curriculum selectors are unverified (the page is rendered by the app); News uses its Ghost theme.
 */
AV.registerPlatform({
  id: 'freecodecamp-learn',
  name: 'freeCodeCamp',
  hosts: ['www.freecodecamp.org'],
  path: /^\/learn\//,
  container: ['#description', '.challenge-instructions', '#instructions', '.lecture-content'],
  title: ['#content-start', '.challenge-title', 'h1'],
  skip: '#test-suite, .challenge-test-suite, .monaco-editor',
});

AV.registerPlatform({
  id: 'freecodecamp-news',
  name: 'freeCodeCamp News',
  hosts: ['www.freecodecamp.org'],
  path: /^\/news\/./,
  container: ['.post-full-content', 'article .post-content'],
  title: ['.post-full-title', 'h1'],
  skip: '.post-full-byline, .social-row, .learn-cta-row',
});
