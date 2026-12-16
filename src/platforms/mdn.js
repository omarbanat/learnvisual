/**
 * Learn Visual platform: MDN Web Docs (guides, Learn area and reference). Verified against a public page.
 */
AV.registerPlatform({
  id: 'mdn',
  name: 'MDN Web Docs',
  hosts: ['developer.mozilla.org'],
  path: /^\/[a-z]{2}(-[A-Z]{2})?\/docs\//,
  container: ['main#content .reference-layout__body', 'main#content article', 'main#content'],
  title: ['main#content h1'],
  skip: '.example-header, .metadata, .bc-table, .bc-legend, .section-content > .prev-next',
  callout: '.notecard',
});
