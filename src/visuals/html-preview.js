/**
 * Learn Visual: live HTML/CSS playground (platform-agnostic visual).
 *
 * Renders an HTML code sample in a locked-down frame beside an editable copy, so the learner can
 * change the markup and see the result. The frame runs no scripts and loads nothing from the
 * network: it is sandboxed and carries its own Content Security Policy.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const MAX_LEN = 6000;
  // No scripts or network: only inline styles and data: images. Fonts fall back to system fonts.
  const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
  const BASE_STYLE = 'body{font:15px/1.5 system-ui,sans-serif;margin:12px;color:#111;background:#fff}';

  const TAGS = /<([a-z][a-z0-9-]*)\b[^>]*>/gi;
  // Attack payloads are taught as text, not as pages to render.
  const PAYLOAD = /<script\b|\son\w+\s*=|javascript:|<iframe\b|<object\b|<embed\b|<svg\b[^>]*\sonload/i;

  function looksLikeHtml(text) {
    const t = text.trim();
    if (t.length > MAX_LEN || !/^</.test(t) || PAYLOAD.test(t)) return false;
    const tags = [...t.matchAll(TAGS)].map((m) => m[1].toLowerCase());
    const closes = (t.match(/<\/[a-z][a-z0-9-]*\s*>/gi) || []).length;
    // At least two elements, mostly closed: a real snippet, not a lone tag or a template fragment.
    return tags.length >= 2 && closes >= 1 && !/\{\{|\{%|<\?php|<%/.test(t);
  }

  const doc = (html) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>${BASE_STYLE}</style>${html}`;

  function render(text) {
    const original = text.trim();
    const frame = h('iframe', { class: 'av-html-frame', sandbox: '', title: 'Preview of the HTML sample', referrerpolicy: 'no-referrer' });
    const editor = h('textarea', { class: 'av-input av-html-edit', spellcheck: 'false', rows: Math.min(14, original.split('\n').length + 1) });
    editor.value = original;

    let timer = null;
    const update = () => { frame.srcdoc = doc(editor.value); };
    editor.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 250); });
    editor.addEventListener('keydown', (e) => {
      // Tab indents instead of leaving the editor.
      if (e.key !== 'Tab') return;
      e.preventDefault();
      editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end');
      editor.dispatchEvent(new Event('input'));
    });
    update();

    return h('div', { class: 'av-visual av-html' },
      h('div', { class: 'av-visual-head' },
        h('div', { class: 'av-visual-title' }, '🧪 Try it: edit the code, watch the result'),
        h('button', { class: 'av-btn small ghost', type: 'button', onClick: () => { editor.value = original; update(); } }, '↺ Reset')),
      h('div', { class: 'av-html-grid' },
        h('div', {}, h('div', { class: 'av-html-label' }, 'Code'), editor),
        h('div', {}, h('div', { class: 'av-html-label' }, 'Result'), frame)),
      h('div', { class: 'av-muted av-html-note' }, 'Scripts and external files are switched off in this preview.'));
  }

  AV.registerVisual({
    id: 'html-preview',
    priority: 8,
    test: looksLikeHtml,
    render,
  });
})();
