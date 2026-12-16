/**
 * Learn Visual platform: Pluralsight video transcripts (open the Transcript panel first) and
 * text-based guides. Course pages need a session: selectors are unverified.
 */
AV.registerPlatform({
  id: 'pluralsight',
  name: 'Pluralsight',
  hosts: ['app.pluralsight.com'],
  path: /^\/(course-player|ilx|guides|labs)/,
  container: ['[class*="guide-content"]', '[data-testid="guide-body"]'],
  title: ['[data-testid="clip-title"]', 'h1'],
  transcript: { container: '[class*="transcript"]', cue: '[class*="transcript"] p, [class*="transcript-line"], [data-testid="transcript-line"]' },
  heuristic: false,
});
