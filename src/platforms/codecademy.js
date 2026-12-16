/**
 * Learn Visual platform: Codecademy lessons, articles and docs.
 * Lesson pages need a session: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'codecademy',
  name: 'Codecademy',
  hosts: ['www.codecademy.com'],
  path: /^\/(courses|learn|journeys|paths|article|resources)\//,
  container: ['[data-testid="narrative"]', '[class*="Narrative"]', '[data-testid="article-body"]'],
  skip: '[data-testid="checkpoints"], [class*="Checkpoint"]',
});
