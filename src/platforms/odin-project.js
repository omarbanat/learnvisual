/**
 * Learn Visual platform: The Odin Project lessons. Verified against a public lesson.
 */
AV.registerPlatform({
  id: 'odin-project',
  name: 'The Odin Project',
  hosts: ['www.theodinproject.com'],
  path: /^\/lessons\//,
  container: ['.lesson-content'],
  title: ['main header h1', 'main h1'],
  skip: '.anchor-link',
  callout: '.lesson-note',
});
