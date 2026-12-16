/**
 * Learn Visual platform: CyberDefenders labs and blog.
 * Lab pages need a session: selectors are unverified and detection falls back to prose density.
 */
AV.registerPlatform({
  id: 'cyberdefenders',
  name: 'CyberDefenders',
  hosts: ['cyberdefenders.org'],
  path: /^\/(blueteam-ctf-challenges|blog)\/[^/]+/,
  container: ['.lab-description', '.prose', 'article'],
  skip: '[class*="question"], [class*="flag"]',
  callout: '.alert',
});
