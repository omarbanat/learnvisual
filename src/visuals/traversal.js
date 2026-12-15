// Path traversal engine: a fake server filesystem, path resolution, and an animated tree.
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const BASE = '/var/www/images';

  const PASSWD = [
    'root:x:0:0:root:/root:/bin/bash',
    'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin',
    'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin',
    'carlos:x:12002:12002::/home/carlos:/bin/bash',
  ].join('\n');

  // A small, believable Linux filesystem. Strings are files, objects are folders.
  const FS = {
    etc: { passwd: PASSWD, hosts: '127.0.0.1   localhost\n10.0.4.2    db.internal', shadow: { __denied: true } },
    home: { carlos: { 'secret.txt': 'carlos: my backup password is hunter2' } },
    var: {
      www: {
        images: { '218.png': '🖼️ [PNG image bytes: a product photo]', '219.png': '🖼️ [PNG image bytes]' },
        html: { 'index.php': '<?php include "config.php"; ...' },
      },
    },
    windows: { 'win.ini': '; for 16-bit app support\n[fonts]\n[extensions]\n[mci extensions]\n[files]' },
  };

  const fmt = (parts) => '/' + parts.join('/');
  const splitAbs = (p) => p.split(/[\/\\]+/).filter(Boolean);

  function lookup(parts) {
    let node = FS;
    for (const p of parts) {
      if (node == null || typeof node !== 'object' || node.__denied) return undefined;
      node = node[p];
    }
    return node;
  }

  /** Read a resolved path from the fake filesystem. */
  function readFile(parts) {
    const node = lookup(parts);
    if (node === undefined) return { status: 404, body: `No such file: ${fmt(parts)}` };
    if (typeof node === 'object' && node.__denied) return { status: 403, body: 'Permission denied (the web server user cannot read it)' };
    if (typeof node === 'object') return { status: 400, body: `${fmt(parts)} is a directory, not a file` };
    return { status: 200, body: node };
  }

  /** Split "../..\\etc/passwd" into tokens that keep their separator, for display. */
  function tokenize(rel) {
    const out = [];
    const re = /([^\/\\]*)([\/\\]|$)/g;
    let m;
    while ((m = re.exec(rel)) && m[0] !== '') out.push({ name: m[1], sep: m[2] });
    return out;
  }

  /** Walk from a start directory through a relative path, recording each move. */
  function walk(startParts, rel) {
    const cur = [...startParts];
    const steps = [];
    for (const { name, sep } of tokenize(rel)) {
      const label = name + sep;
      if (name === '') continue;
      if (name === '.') {
        steps.push({ label, kind: 'stay', at: [...cur], note: '"." means "this folder": stay put' });
      } else if (name === '..') {
        if (!cur.length) {
          steps.push({ label, kind: 'clamp', at: [], note: 'Already at the root "/": extra ../ do nothing' });
        } else {
          cur.pop();
          steps.push({ label, kind: 'up', at: [...cur], note: `Up one level → ${fmt(cur)}` });
        }
      } else {
        cur.push(name);
        steps.push({ label, kind: 'down', at: [...cur], note: `Into ${name}` });
      }
    }
    return { steps, final: cur };
  }

  /** Normalise any absolute path ("/a/b/../c" → "/c"). */
  function resolve(path) {
    return fmt(walk([], path.replace(/^[\/\\]+/, '')).final);
  }

  /** Work out where an animation should start from code text such as a URL or a full path. */
  function interpret(text) {
    const t = text.trim();
    const q = t.match(/filename=([^&\s"']+)/i);
    if (q) {
      const value = AV.percentDecode(q[1]);
      return /^[\/\\]/.test(value) ? { start: [], rel: value } : { start: splitAbs(BASE), rel: value };
    }
    const base = BASE + '/';
    if (t.startsWith(base)) return { start: splitAbs(BASE), rel: t.slice(base.length) };
    if (/^[\/\\]/.test(t)) return { start: [], rel: t };
    return { start: splitAbs(BASE), rel: t };
  }

  const looksLikeTraversal = (t) => /\.\.[\/\\]|%2e%2e|%252e/i.test(t);

  // ---- Animated tree -----------------------------------------------------

  function buildTree(extraPaths) {
    // Copy FS shape into a tree of {name, dir, children}.
    const toNode = (name, val) => ({
      name,
      dir: typeof val === 'object',
      children: typeof val === 'object' && !val.__denied
        ? Object.entries(val).map(([k, v]) => toNode(k, v))
        : [],
    });
    const root = toNode('', FS);
    // Only show the Windows folder when a path actually goes there.
    const wantsWindows = extraPaths.some((p) => p[0] === 'windows');
    if (!wantsWindows) root.children = root.children.filter((c) => c.name !== 'windows');
    // Make sure every visited path exists (e.g. a file the attacker guessed).
    for (const parts of extraPaths) {
      let node = root;
      parts.forEach((p, i) => {
        let child = node.children.find((c) => c.name === p);
        if (!child) {
          child = { name: p, dir: i < parts.length - 1, children: [], ghost: true };
          node.children.push(child);
        }
        node = child;
      });
    }
    return root;
  }

  function renderTree(root, rowsByPath) {
    const rows = [];
    const visit = (node, parts, depth) => {
      const path = fmt(parts);
      const icon = parts.length === 0 ? '🖥️' : node.dir ? '📁' : '📄';
      const row = h('div', { class: `av-tree-row${node.ghost ? ' ghost' : ''}`, style: { '--d': depth } },
        h('span', { class: 'av-tree-icon' }, icon),
        h('span', { class: 'av-tree-name' }, parts.length ? node.name : '/ (root)'),
        h('span', { class: 'av-tree-tag' }));
      rowsByPath.set(path, row);
      rows.push(row);
      const kids = [...node.children].sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
      kids.forEach((k) => visit(k, [...parts, k.name], depth + 1));
    };
    visit(root, [], 0);
    return h('div', { class: 'av-tree' }, rows);
  }

  /**
   * Interactive animation of a traversal payload climbing the directory tree.
   * opts: { start: string[], rel: string, editable?: boolean, title?: string }
   */
  function TraversalAnimator(opts) {
    let start = opts.start;
    let rel = opts.rel;
    let timer = null;
    let stepIndex = -1;
    let model;
    const rows = new Map();

    const treeHost = h('div', { class: 'av-tr-tree-host' });
    const tokensEl = h('div', { class: 'av-tr-tokens' });
    const caption = h('div', { class: 'av-tr-caption' }, 'Press ▶ Play to watch the path being resolved.');
    const result = h('div', { class: 'av-tr-result' });

    const baseLabel = () => (start.length ? fmt(start) + '/' : '');
    const input = h('input', {
      class: 'av-input av-mono', value: rel, spellcheck: 'false',
      'aria-label': 'Path to resolve',
    });
    input.addEventListener('input', () => { rel = input.value; rebuild(); });

    const playBtn = h('button', { class: 'av-btn primary', type: 'button', onClick: () => play() }, '▶ Play');
    const stepBtn = h('button', { class: 'av-btn', type: 'button', onClick: () => step() }, 'Step ⏭');
    const resetBtn = h('button', { class: 'av-btn ghost', type: 'button', onClick: () => rebuild() }, '↺ Reset');

    function rebuild() {
      clearInterval(timer);
      timer = null;
      stepIndex = -1;
      model = walk(start, rel);
      rows.clear();
      const tree = buildTree([start, ...model.steps.map((s) => s.at)]);
      treeHost.replaceChildren(renderTree(tree, rows));
      const baseRow = rows.get(fmt(start));
      if (baseRow) {
        baseRow.classList.add('base');
        baseRow.querySelector('.av-tree-tag').textContent = start.length ? 'start: the app\'s folder' : 'start: absolute path';
        baseRow.classList.add('cur');
      }
      tokensEl.replaceChildren(
        ...(start.length ? [h('span', { class: 'av-tr-token base' }, baseLabel())] : []),
        ...model.steps.map((s) => h('span', { class: `av-tr-token ${s.kind}` }, s.label)),
      );
      caption.textContent = 'Press ▶ Play to watch the path being resolved.';
      result.replaceChildren();
      result.className = 'av-tr-result';
    }

    function showStep(i) {
      const s = model.steps[i];
      rows.forEach((r) => r.classList.remove('cur'));
      const row = rows.get(fmt(s.at));
      if (row) {
        row.classList.add('cur', 'trail');
        row.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      }
      tokensEl.querySelectorAll('.av-tr-token:not(.base)').forEach((t, j) => {
        t.classList.toggle('now', j === i);
        t.classList.toggle('done', j < i);
      });
      caption.replaceChildren(h('code', {}, s.label), ' ', s.note);
      if (i === model.steps.length - 1) finish();
    }

    function finish() {
      const finalPath = fmt(model.final);
      const read = readFile(model.final);
      const row = rows.get(finalPath);
      const insideBase = finalPath.startsWith(BASE + '/') || finalPath === BASE;
      if (row) row.classList.add(read.status === 200 && !insideBase ? 'hit' : read.status === 200 ? 'ok' : 'miss');
      result.className = `av-tr-result show ${read.status === 200 ? (insideBase ? 'ok' : 'bad') : 'miss'}`;
      result.replaceChildren(
        h('div', { class: 'av-tr-final' },
          'File actually opened: ', h('code', {}, finalPath),
          read.status === 200 && !insideBase ? h('span', { class: 'av-pill bad' }, '🔓 outside the images folder!') : null,
          read.status === 200 && insideBase ? h('span', { class: 'av-pill ok' }, '✓ inside the images folder') : null,
          read.status !== 200 ? h('span', { class: 'av-pill miss' }, `${read.status}`) : null),
        h('pre', { class: 'av-file' }, read.body),
      );
    }

    function step() {
      if (!model.steps.length) return;
      if (stepIndex >= model.steps.length - 1) rebuild();
      stepIndex += 1;
      showStep(stepIndex);
    }

    function play() {
      if (timer) return;
      rebuild();
      if (!model.steps.length) return;
      timer = setInterval(() => {
        step();
        if (stepIndex >= model.steps.length - 1) { clearInterval(timer); timer = null; }
      }, 750);
    }

    rebuild();

    const el = h('div', { class: 'av-visual av-tr' },
      h('div', { class: 'av-visual-title' }, opts.title || '🧭 Watch the path climb the folders'),
      opts.editable !== false
        ? h('label', { class: 'av-tr-inputrow' },
          start.length ? h('span', { class: 'av-mono av-muted' }, baseLabel()) : null, input)
        : null,
      tokensEl,
      h('div', { class: 'av-tr-grid' }, treeHost, h('div', {}, caption, result)),
      h('div', { class: 'av-row-btns' }, playBtn, stepBtn, resetBtn));

    el.av = {
      setPath(newStart, newRel) { start = newStart; rel = newRel; input.value = newRel; rebuild(); },
      play,
    };
    return el;
  }

  AV.registerVisual({
    id: 'traversal-tree',
    priority: 5,
    test: (text, ctx) => {
      if (!looksLikeTraversal(text)) return false;
      // A URL whose very next code block shows the same path gets the tree there instead.
      const isUrl = /^https?:|\?/.test(text.trim());
      if (isUrl && ctx.nextCode && looksLikeTraversal(ctx.nextCode) && !/^https?:/.test(ctx.nextCode)) return false;
      return true;
    },
    render: (text) => {
      const { start, rel } = interpret(text);
      return TraversalAnimator({ start, rel });
    },
  });

  AV.traversal = { BASE, FS, PASSWD, walk, resolve, readFile, splitAbs, fmt, interpret, looksLikeTraversal, TraversalAnimator };
})();
