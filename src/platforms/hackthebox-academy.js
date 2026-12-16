/**
 * Learn Visual platform: Hack The Box Academy module sections.
 *
 * Section pages need a session, so the container selectors are unverified; detection falls
 * back to the densest block of prose. Public module previews are sign-up pages and are skipped.
 */
AV.registerPlatform({
  id: 'htb-academy',
  name: 'Hack The Box Academy',
  hosts: ['academy.hackthebox.com'],
  path: /^\/module\/\d+\/section\//,
  container: ['.training-module', '#module-content', '.module-content', '.academy-module-content-main'],
  title: ['.training-module h1', '.page-title', 'h1'],
  skip: '[class*="question"], [class*="target-system"], .vpn-section',
  callout: '.alert',
});
