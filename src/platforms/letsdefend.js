/**
 * Learn Visual platform: LetsDefend courses (now part of Hack The Box).
 * Course pages need a session: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'letsdefend',
  name: 'LetsDefend',
  hosts: ['app.letsdefend.io'],
  path: /^\/(training|course|academy)/,
  container: ['.lesson-content', '.course-content', '.markdown-body', 'article'],
  skip: '[class*="question"], [class*="quiz"]',
  callout: '.alert',
});
