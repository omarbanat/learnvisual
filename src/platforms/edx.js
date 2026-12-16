/**
 * Learn Visual platform: edX course units.
 *
 * edX renders each unit inside an iframe served from courses.edx.org/xblock/…, so the content
 * script runs in that frame (see `all_frames` in the manifest) and the player opens over the
 * unit. Course pages need a session: selectors are unverified.
 */
AV.registerPlatform({
  id: 'edx',
  name: 'edX',
  hosts: ['courses.edx.org'],
  path: /^\/xblock\//,
  container: ['.xblock-student_view-vertical', '.vert-mod', '.xblock-student_view-html'],
  title: ['h2.unit-title', 'h1', 'h2'],
  transcript: { container: '.subtitles', cue: '.subtitles-menu li, .subtitles li' },
  skip: '.problems-wrapper, .xblock-student_view-problem, .video-controls',
  heuristic: false,
});
