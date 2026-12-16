/**
 * Learn Visual platform: PortSwigger Web Security Academy.
 *
 * Layouts:
 *  - Learning-path pages: `.learning-path-content-main-static`, titled by its first heading.
 *  - Topic pages: the first <h1>, preferably inside <main>; its parent is the container.
 */
AV.registerPlatform({
  id: 'portswigger',
  name: 'PortSwigger Web Security Academy',
  hosts: ['portswigger.net'],
  path: /^\/web-security\//,
  code: 'code.code-scrollable, code[class*="code"]',
  callout: '.highlightedarea',
  find() {
    const lp = document.querySelector('.learning-path-content-main-static');
    const lpTitle = lp?.querySelector(':scope > h1, :scope > h2, :scope > h3');
    if (lpTitle) return { container: lp, h1: lpTitle, kind: 'learning-path' };

    const h1 = document.querySelector('main h1') || document.querySelector('h1');
    if (h1) return { container: h1.parentElement, h1, kind: 'topic' };
    return null;
  },
});
