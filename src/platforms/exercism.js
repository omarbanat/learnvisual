/**
 * Learn Visual platform: Exercism concept pages and exercise instructions.
 * Concept pages verified against a public page.
 */
AV.registerPlatform({
  id: 'exercism',
  name: 'Exercism',
  hosts: ['exercism.org'],
  path: /^\/tracks\/./,
  container: ['.c-textual-content', '.c-exercise-instructions', '.instructions'],
  title: ['header h1', 'h1'],
  // "Basics <small>in</small> <img alt="Python">" reads as "Basics in Python".
  titleText: (el) => {
    const track = el.querySelector('img[alt]')?.alt;
    const name = AV.text(el).replace(/\s+in$/, '');
    return track ? `${name} in ${track}` : name;
  },
  callout: '.c-textblock-caution, .c-textblock-note',
});
