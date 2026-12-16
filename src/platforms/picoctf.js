/**
 * Learn Visual platform: the picoCTF CTF Primer (a single long Asciidoctor page).
 * Verified against the public page.
 */
AV.registerPlatform({
  id: 'picoctf-primer',
  name: 'picoCTF Primer',
  hosts: ['primer.picoctf.org'],
  container: ['#content'],
  title: ['#header h1'],
  skip: '#toc, #footer',
  callout: '.admonitionblock',
});
