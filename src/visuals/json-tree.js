/**
 * Learn Visual: JSON explorer (platform-agnostic visual).
 *
 * Shows a JSON code block as a collapsible tree. Clicking a value shows its type and the
 * JavaScript expression that reaches it, such as data.users[0].name.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const MAX_LEN = 20000;
  const IDENT = /^[A-Za-z_$][\w$]*$/;

  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  const step = (key) => (typeof key === 'number' ? `[${key}]` : IDENT.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`);
  const preview = (v) => {
    const t = typeOf(v);
    if (t === 'array') return `[ ${v.length} item${v.length === 1 ? '' : 's'} ]`;
    if (t === 'object') return `{ ${Object.keys(v).length} key${Object.keys(v).length === 1 ? '' : 's'} }`;
    return JSON.stringify(v);
  };

  function parse(text) {
    const t = text.trim();
    if (t.length > MAX_LEN || !/^[{[]/.test(t)) return undefined;
    try {
      const v = JSON.parse(t);
      // A flat list of numbers or strings reads fine as text: only objects and nested data get a tree.
      const nested = Object.values(v).some((x) => x && typeof x === 'object');
      return nested || (!Array.isArray(v) && Object.keys(v).length >= 2) ? v : undefined;
    } catch (_) {
      return undefined;
    }
  }

  function render(text) {
    const data = parse(text);
    const info = h('div', { class: 'av-ua-explain' }, 'Click any value to see how code reaches it. Click ▸ to open or close a branch.');
    const rows = [];

    const select = (row, path, v) => {
      rows.forEach((r) => r.classList.toggle('active', r === row));
      const t = typeOf(v);
      const copy = h('button', {
        class: 'av-chip-btn', type: 'button',
        onClick: () => navigator.clipboard?.writeText(path).then(() => { copy.textContent = '✓ copied'; }),
      }, 'copy');
      info.replaceChildren(
        h('div', {}, h('strong', {}, 'Path: '), h('code', { class: 'av-json-path' }, path), ' ', copy),
        h('div', { class: 'av-muted' }, `Type: ${t}`,
          t === 'array' ? ` with ${v.length} items, numbered from 0` : t === 'object' ? ` with keys ${Object.keys(v).slice(0, 6).join(', ')}${Object.keys(v).length > 6 ? '…' : ''}` : ''));
    };

    function node(key, v, path, depth) {
      const t = typeOf(v);
      const branch = t === 'object' || t === 'array';
      const label = key === null ? null : h('span', { class: typeof key === 'number' ? 'av-json-idx' : 'av-json-key' }, typeof key === 'number' ? key : `"${key}"`);
      const head = h('div', { class: 'av-json-row', style: { '--d': depth } },
        branch ? h('button', { class: 'av-json-tog', type: 'button', 'aria-label': 'Open or close' }, '▾') : h('span', { class: 'av-json-tog-pad' }),
        label, label ? h('span', { class: 'av-muted' }, ': ') : null,
        h('span', { class: `av-json-v t-${t}` }, branch ? preview(v) : JSON.stringify(v)));
      rows.push(head);
      head.addEventListener('click', (e) => {
        if (e.target.closest('.av-json-tog')) {
          box.classList.toggle('closed');
          return;
        }
        select(head, path, v);
      });
      if (!branch) return head;
      const kids = t === 'array'
        ? v.map((x, i) => node(i, x, `${path}[${i}]`, depth + 1))
        : Object.entries(v).map(([k, x]) => node(k, x, path + step(k), depth + 1));
      const box = h('div', { class: `av-json-branch${depth >= 2 ? ' closed' : ''}` }, head, h('div', { class: 'av-json-kids' }, kids));
      return box;
    }

    const tree = h('div', { class: 'av-json' }, node(null, data, 'data', 0));
    const setAll = (closed) => tree.querySelectorAll('.av-json-branch').forEach((b, i) => b.classList.toggle('closed', closed && i > 0));
    return h('div', { class: 'av-visual av-json-box' },
      h('div', { class: 'av-visual-head' },
        h('div', { class: 'av-visual-title' }, '🌳 Explore this JSON'),
        h('div', { class: 'av-row-btns tight' },
          h('button', { class: 'av-btn small ghost', type: 'button', onClick: () => setAll(false) }, 'Open all'),
          h('button', { class: 'av-btn small ghost', type: 'button', onClick: () => setAll(true) }, 'Close all'))),
      tree, info);
  }

  AV.registerVisual({
    id: 'json-tree',
    priority: 12,
    test: (text) => parse(text) !== undefined,
    render,
  });
})();
