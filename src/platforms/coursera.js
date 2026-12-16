/**
 * Learn Visual platform: Coursera reading items, and video transcripts.
 * Course items need a session: selectors are unverified.
 */
AV.registerPlatform({
  id: 'coursera',
  name: 'Coursera',
  hosts: ['www.coursera.org'],
  path: /^\/learn\/.+\/(supplement|lecture|reading|item)\//,
  container: ['[data-testid="cml-viewer"]', '.rc-CML', '.reading-body'],
  title: ['h1', '[data-testid="item-title"]'],
  transcript: { container: '.rc-Transcript, [data-testid="transcript"]', cue: '.rc-Phrase, [data-testid="phrase"], .phrases span' },
  heuristic: false,
});
