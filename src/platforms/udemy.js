/**
 * Learn Visual platform: Udemy article lectures, and transcripts of video lectures
 * (open the Transcript panel first). Course pages need a session: selectors are unverified.
 */
AV.registerPlatform({
  id: 'udemy',
  name: 'Udemy',
  hosts: ['www.udemy.com'],
  path: /^\/course\/[^/]+\/learn\//,
  container: ['[data-purpose="safely-set-inner-html:rich-text-viewer:html"]', '[class*="article-asset"]'],
  title: ['[data-purpose="item-title"]', '[class*="curriculum-item"][aria-current="true"]'],
  transcript: { container: '[data-purpose="transcript-panel"]', cue: '[data-purpose="cue-text"], [data-purpose="transcript-cue"]' },
  heuristic: false,
});
