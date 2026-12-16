/**
 * Learn Visual platform: W3Schools tutorials. Verified against a public tutorial page.
 *
 * Examples are `.w3-example` boxes holding an "Example" heading, a `.w3-code` sample and a
 * "Try it Yourself" link: the heading and link are dropped and the sample becomes a code block.
 */
AV.registerPlatform({
  id: 'w3schools',
  name: 'W3Schools',
  hosts: ['www.w3schools.com'],
  container: ['#main'],
  title: ['#main h1'],
  code: '.w3-code',
  skip: [
    '#mainLeaderboard', '#midcontentadcontainer', '[id*="Leaderboard"]', '.nextprev',
    '#user-profile-bottom-wrapper', '#getdiploma', '.w3-example > h3', '.w3-example > a.w3-btn',
    '.ws-hide', '.w3-clear',
  ].join(','),
  callout: '.w3-note, .w3-panel.w3-info, .w3-panel.w3-note',
});
