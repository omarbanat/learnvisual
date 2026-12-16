/**
 * Learn Visual platform: LinkedIn Learning video transcripts (open the Transcript tab first).
 * Course pages need a session: selectors are unverified.
 */
AV.registerPlatform({
  id: 'linkedin-learning',
  name: 'LinkedIn Learning',
  hosts: ['www.linkedin.com'],
  path: /^\/learning\/[^/]+\/./,
  title: ['.classroom-nav__title', 'h1'],
  transcript: { container: '.classroom-transcript, [class*="transcript"]', cue: '.classroom-transcript__lines p, .classroom-transcript__line, [class*="transcript__line"]' },
  heuristic: false,
});
