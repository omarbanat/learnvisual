// Entry point: build the lesson from the page and mount the player.
(() => {
  const AV = globalThis.AV;
  if (AV.started) return;
  AV.started = true;

  AV.cssUrl = AV.cssUrl || chrome.runtime.getURL('src/player.css');
  AV.logoUrl = AV.logoUrl || chrome.runtime.getURL('icons/icon48.png');
  AV.logoSmallUrl = AV.logoSmallUrl || chrome.runtime.getURL('icons/icon32.png');

  let state = 'pending'; // pending | ready | none
  let current = null; // { player, container, signature }

  /** A small message in the corner, so a click on the icon never silently does nothing. */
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

  function removeUi() {
    document.querySelectorAll('#learnvisual-host, .learnvisual-inline, #academy-visualizer-host, .academy-visualizer-inline').forEach((e) => e.remove());
  }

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

  const signatureOf = (article) => article
    ? `${AV.text(article.h1)}|${article.container.querySelectorAll('p, li, code.code-scrollable').length}`
    : '';

  async function start() {
    // Copies left behind by an earlier version of the extension (after a reload).
    removeUi();
    current = null;

    const article = AV.findArticle();
    const topic = AV.topicFor(location);
    const lesson = article && AV.buildLesson(article, { breakBefore: topic?.breakBefore });
    if (!lesson?.cards.length) {
      state = 'none';
      AV.player = null;
      if (AV.openOnStart) toast('LearnVisual: no lesson text found on this page. Open a topic or learning-path page.');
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
    console.warn('[LearnVisual]', err);
    if (AV.openOnStart) toast(`LearnVisual hit an error: ${err.message}`);
    AV.openOnStart = false;
  });

  // Toolbar icon. Registered right away so a click is never lost.
  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type !== 'AV_TOGGLE') return;
      if (state === 'ready' && AV.player) AV.player.toggle();
      else if (state === 'pending') AV.openOnStart = true;
      else toast('LearnVisual: no lesson text found on this page. Open a topic or learning-path page.');
    });
  }

  // Learning paths can swap the lesson without a full page load ("Continue"). Rebuild when that happens.
  let debounce = null;
  new MutationObserver(() => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (state === 'pending') return;
      if (current?.player.isOpen) return;
      const article = AV.findArticle();
      const changed = !current
        ? !!article
        : !article || article.container !== current.container || signatureOf(article) !== current.signature;
      if (changed) { state = 'pending'; run(); }
    }, 600);
  }).observe(document.body, { childList: true, subtree: true });

  // Lab-status widgets are filled in by the site's own scripts: give them a moment.
  setTimeout(run, 400);
})();
