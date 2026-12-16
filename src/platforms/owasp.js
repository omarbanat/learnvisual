/**
 * Learn Visual platforms: OWASP Cheat Sheet Series and the Web Security Testing Guide (WSTG).
 * Both verified against public pages.
 */
AV.registerPlatform({
  id: 'owasp-cheatsheets',
  name: 'OWASP Cheat Sheet Series',
  hosts: ['cheatsheetseries.owasp.org'],
  path: /^\/cheatsheets\//,
  container: ['article.md-content__inner'],
  title: ['article.md-content__inner h1'],
  skip: '.headerlink, .md-source-file',
  callout: '.admonition',
});

AV.registerPlatform({
  id: 'owasp-wstg',
  name: 'OWASP Web Security Testing Guide',
  hosts: ['owasp.org'],
  path: /^\/www-project-web-security-testing-guide\//,
  container: ['article.doc-content', 'main#main-content'],
  title: ['article.doc-content h1'],
  skip: '.headerlink',
  callout: 'blockquote',
});
