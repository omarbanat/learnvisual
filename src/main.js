/**
 * Learn Visual: content-script entry point.
 *
 * Builds the lesson model for the current page, mounts the player, wires the toolbar toggle,
 * and rebuilds when the host page swaps lesson content in place (learning-path navigation).
 */
(() => {
  const AV = globalThis.AV;
  if (AV.started) return;
  AV.started = true;

  AV.cssUrl = AV.cssUrl || chrome.runtime.getURL('src/player.css');
  AV.logoUrl = AV.logoUrl || chrome.runtime.getURL('icons/icon48.png');
  AV.logoSmallUrl = AV.logoSmallUrl || chrome.runtime.getURL('icons/icon32.png');

  const NO_LESSON = 'Learn Visual: no lesson text found on this page. Open a lesson, article or reading page (for videos, open the transcript first).';

  let state = 'pending'; // 'pending' | 'ready' | 'none' (no lesson on this page)
  let current = null; // { player, container, signature }, used for change detection

  /** Transient corner notice. Guarantees feedback when the toolbar action cannot proceed. */
  function toast(text) {
    document.getElementById('learnvisual-toast')?.remove();
    const el = AV.h('div', {
      id: 'learnvisual-toast',
      style: {
        position: 'fixed', right: '22px', bottom: '22px', zIndex: '2147483647', maxWidth: '340px',
        padding: '12px 16px', borderRadius: '12px', background: '#0d1020', color: '#e7e9f4',
        font: '14px/1.45 system-ui, sans-serif', boxShadow: '0 10px 30px rgba(0,0,0,.35)',
        borderLeft: '4px solid #f5a524',
      },
    }, text);
    document.documentElement.append(el);
    setTimeout(() => el.remove(), 5000);
  }

  /** Removes all injected UI, including instances left behind by a previous extension context. */
  function removeUi() {
    document.querySelectorAll('#learnvisual-host, .learnvisual-inline, #academy-visualizer-host, .academy-visualizer-inline').forEach((e) => e.remove());
  }

  /** Adds an inline entry point beneath each code block that has an interactive visual. */
  function addInlineButtons(player) {
    player.cards.forEach((card, i) => {
      if (card.kind !== 'content') return;
      for (const node of card.nodes) {
        if (!AV.isCodeBlock(node)) continue;
        const ctx = { nextCode: card.nextCode?.get(node) };
        if (!AV.visualsFor(node.textContent.trim(), ctx).length) continue;
        const btn = AV.h('button', {
          type: 'button',
          class: 'learnvisual-inline',
          style: {
            display: 'inline-flex', alignItems: 'center', gap: '6px', margin: '6px 0 14px',
            padding: '6px 12px', borderRadius: '999px', border: '1px solid #f5a524',
            background: '#fff8eb', color: '#8a5300', font: '600 13px/1.2 system-ui, sans-serif', cursor: 'pointer',
          },
          onClick: () => player.open(i),
        }, '✨ See this interactively');
        node.after(btn);
      }
    });
  }

  /** Inexpensive fingerprint of the lesson content, used to detect in-place page swaps. */
  const signatureOf = (article) => article
    ? `${AV.text(article.h1)}|${article.container.querySelectorAll('p, li, pre, code.code-scrollable').length}`
    : '';

  /** (Re)builds the lesson and player. Safe to call repeatedly: tears down prior UI first. */
  async function start() {
    // UI from a previous extension context survives extension reloads; clear it before mounting.
    removeUi();
    current = null;

    const article = AV.findArticle();
    const topic = AV.topicFor(location);
    const lesson = article && AV.buildLesson(article, { breakBefore: topic?.breakBefore });
    if (!lesson?.cards.length) {
      state = 'none';
      AV.player = null;
      if (AV.openOnStart) toast(NO_LESSON);
      AV.openOnStart = false;
      return;
    }

    const player = new AV.Player(lesson, topic);
    await player.mount();
    addInlineButtons(player);
    AV.player = player;
    current = { player, container: article.container, signature: signatureOf(article) };
    state = 'ready';

    if (AV.openOnStart) {
      AV.openOnStart = false;
      player.open();
    }
  }

  const run = () => start().catch((err) => {
    state = 'none';
    console.warn('[Learn Visual]', err);
    if (AV.openOnStart) toast(`Learn Visual hit an error: ${err.message}`);
    AV.openOnStart = false;
  });

  // Register the toolbar listener before the first build so early clicks are deferred, not dropped.
  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type !== 'AV_TOGGLE') return;
      if (state === 'ready' && AV.player) AV.player.toggle();
      else if (state === 'pending') AV.openOnStart = true;
      else toast(NO_LESSON);
    });
  }

  // Learning-path navigation and single-page apps replace lesson content without a page load,
  // so rebuild on change.
  // Debounced, skipped while the player is open, and keyed on a content signature so mutations
  // caused by our own UI are ignored.
  // Pages that never stop mutating (video players, live editors) would starve a plain debounce,
  // so a check also runs at least every MAX_WAIT ms while mutations keep coming.
  const MAX_WAIT = 3000;
  let debounce = null;
  let firstPending = 0;
  new MutationObserver(() => {
    clearTimeout(debounce);
    if (!firstPending) firstPending = Date.now();
    const wait = Date.now() - firstPending >= MAX_WAIT ? 0 : 600;
    debounce = setTimeout(() => {
      firstPending = 0;
      if (state === 'pending') return;
      if (current?.player.isOpen) return;
      const article = AV.findArticle();
      const changed = !current
        ? !!article
        : !article || (!article.synthetic && article.container !== current.container) || signatureOf(article) !== current.signature;
      if (changed) { state = 'pending'; run(); }
    }, wait);
  }).observe(document.body, { childList: true, subtree: true });

  // Defer the first build briefly: lab-status widgets and app-rendered lessons are hydrated by
  // the host page's own scripts.
  setTimeout(run, 400);
})();
