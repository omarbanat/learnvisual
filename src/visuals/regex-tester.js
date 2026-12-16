/**
 * Learn Visual: regular expression explainer and live tester (platform-agnostic visual).
 *
 * Finds a regex in a code block (a JavaScript literal, new RegExp("…"), or Python's re module),
 * breaks the pattern into explained pieces, and highlights its matches in text the learner can
 * edit. Patterns prone to catastrophic backtracking are explained rather than run.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const MAX_INPUT = 1000;
  const MAX_LIST = 20;

  const JS_LITERAL = /(?:^|[=(,:!&|?{};[]|\breturn)\s*\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+)\/([dgimsuyv]*)/m;
  const JS_CTOR = /new\s+RegExp\(\s*(["'`])((?:\\.|(?!\1).)+)\1(?:\s*,\s*["'`]([a-z]*)["'`])?/;
  const PY_RE = /\bre\.(?:compile|match|search|fullmatch|findall|finditer|sub|subn|split)\(\s*[rR]?(["'])((?:\\.|(?!\1).)+)\1/;
  const META = /[\\^$*+?()[\]{}|]/;
  // A quantified group that itself contains a quantifier, e.g. (a+)+ or (\w*)*: exponential backtracking.
  const NESTED = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)(?:[+*]|\{\d+,\})/;

  /** Returns { source, flags, lang } for the first regex in `text`, or null. */
  function extract(text) {
    let m = text.match(PY_RE);
    if (m) return { source: m[2].replace(/\(\?P<(\w+)>/g, '(?<$1>').replace(/\(\?P=(\w+)\)/g, '\\k<$1>'), flags: '', lang: 'Python' };
    m = text.match(JS_CTOR);
    if (m) return { source: m[2].replace(/\\\\/g, '\\'), flags: m[3] || '', lang: 'JavaScript' };
    m = text.match(JS_LITERAL);
    if (m) return { source: m[1], flags: m[2], lang: 'JavaScript' };
    return null;
  }

  const compiles = (source, flags) => {
    try { new RegExp(source, flags); return true; } catch (_) { return false; }
  };

  /** String literals in the code block, other than the pattern itself: the learner's sample text. */
  function samples(text, source) {
    const out = [];
    for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1)[^\n])*)\1/g)) {
      const s = m[2].replace(/\\(["'`\\])/g, '$1');
      if (s && s !== source && !source.includes(s) && s.length <= 120 && !out.includes(s)) out.push(s);
    }
    return out.slice(0, 6).join('\n');
  }

  const ESCAPES = {
    d: 'a digit, 0–9', D: 'anything but a digit', w: 'a word character: letter, digit or _', W: 'anything but a word character',
    s: 'whitespace: space, tab or newline', S: 'anything but whitespace', b: 'a word boundary (matches no character)',
    B: 'not a word boundary', n: 'a newline', t: 'a tab', r: 'a carriage return',
  };

  /** Splits a pattern into explained pieces: [{ text, kind, info }]. */
  function tokenize(src) {
    const out = [];
    let i = 0;
    const quant = () => {
      const m = src.slice(i).match(/^(?:[*+?]|\{\d+(?:,\d*)?\})\??/);
      if (!m) return null;
      i += m[0].length;
      const q = m[0];
      const lazy = q.length > 1 && q.endsWith('?') ? ', as few as possible' : '';
      const base = q[0] === '*' ? 'zero or more times' : q[0] === '+' ? 'one or more times' : q[0] === '?' ? 'optional (zero or one time)'
        : (() => { const [a, b] = q.replace(/[{}?]/g, '').split(','); return b === undefined ? `exactly ${a} times` : b === '' ? `${a} or more times` : `${a} to ${b} times`; })();
      return { text: q, kind: 'quant', info: `Repeat the previous piece ${base}${lazy}.` };
    };
    while (i < src.length) {
      const c = src[i];
      let tok;
      if (c === '\\') {
        const n = src[i + 1] || '';
        tok = { text: `\\${n}`, kind: ESCAPES[n] ? 'class' : 'lit', info: ESCAPES[n] ? `Matches ${ESCAPES[n]}.` : /\d/.test(n) ? `Matches the same text as group ${n} did.` : `Matches a literal "${n}".` };
        i += 2;
      } else if (c === '[') {
        let j = i + 1;
        if (src[j] === '^') j++;
        if (src[j] === ']') j++;
        while (j < src.length && src[j] !== ']') j += src[j] === '\\' ? 2 : 1;
        const set = src.slice(i, j + 1);
        const neg = set[1] === '^';
        tok = { text: set, kind: 'class', info: `Matches one character ${neg ? 'that is NOT' : 'that is'} in this set: ${set.slice(neg ? 2 : 1, -1)}. A-Z style ranges mean every character in between.` };
        i = j + 1;
      } else if (c === '(') {
        const m = src.slice(i).match(/^\((\?(?::|=|!|<=|<!|<\w+>))?/);
        const kinds = { '?:': 'Starts a group that is not captured.', '?=': 'Lookahead: what follows must match, without consuming it.', '?!': 'Negative lookahead: what follows must NOT match.', '?<=': 'Lookbehind: what comes before must match.', '?<!': 'Negative lookbehind: what comes before must NOT match.' };
        const g = m[1];
        tok = { text: m[0], kind: 'group', info: !g ? 'Starts a capture group: the text it matches is saved and numbered.' : kinds[g] || `Starts a named capture group, "${g.slice(2, -1)}".` };
        i += m[0].length;
      } else if (c === ')') {
        tok = { text: ')', kind: 'group', info: 'Ends the group.' }; i++;
      } else if (c === '|') {
        tok = { text: '|', kind: 'alt', info: 'OR: match either the part before or the part after.' }; i++;
      } else if (c === '^') {
        tok = { text: '^', kind: 'anchor', info: 'Anchor: the start of the text (or of a line, with the m flag).' }; i++;
      } else if (c === '$') {
        tok = { text: '$', kind: 'anchor', info: 'Anchor: the end of the text (or of a line, with the m flag).' }; i++;
      } else if (c === '.') {
        tok = { text: '.', kind: 'class', info: 'Matches any single character except a newline.' }; i++;
      } else {
        let j = i;
        while (j < src.length && !/[\\[\]()|^$.*+?{]/.test(src[j])) j++;
        // A quantifier applies only to the last literal character, so leave it as its own piece.
        if (j < src.length && /[*+?{]/.test(src[j]) && j - i > 1) j--;
        if (j === i) j = i + 1;
        const lit = src.slice(i, j);
        tok = { text: lit, kind: 'lit', info: `Matches the literal text "${lit}".` };
        i = j;
      }
      out.push(tok);
      const q = quant();
      if (q) out.push(q);
    }
    return out;
  }

  const escapeForDisplay = (s) => s.replace(/\n/g, '↵\n');

  function render(text) {
    const found = extract(text);
    const flags = new Set([...found.flags].filter((f) => 'ims'.includes(f)));
    // Unicode flags change how the pattern parses, so they stay on; g is always added for matching.
    const fixedFlags = [...found.flags].filter((f) => 'uv'.includes(f)).join('');
    const dangerous = NESTED.test(found.source);

    const explain = h('div', { class: 'av-ua-explain' }, 'Click any piece of the pattern to see what it matches.');
    const pieces = tokenize(found.source).map((t) => {
      const el = h('button', { class: `av-rx-tok k-${t.kind}`, type: 'button' }, t.text);
      el.addEventListener('click', () => {
        pieces.forEach((p) => p.classList.toggle('active', p === el));
        explain.replaceChildren(h('code', {}, t.text), ' ', t.info);
      });
      return el;
    });

    const input = h('textarea', { class: 'av-input av-rx-input', rows: 3, spellcheck: 'false', maxlength: MAX_INPUT, placeholder: 'Type some text to test the pattern against…' });
    input.value = samples(text, found.source);
    // Samples go one per line, so anchored patterns need ^ and $ to work per line to match them.
    if (/^\^|(^|[^\\])\$$/.test(found.source) && input.value.includes('\n')) flags.add('m');
    const view = h('pre', { class: 'av-rx-view' });
    const status = h('div', { class: 'av-rx-status' });
    const list = h('div', { class: 'av-rx-list' });

    function run() {
      const value = input.value.slice(0, MAX_INPUT);
      if (dangerous) {
        view.textContent = value;
        status.replaceChildren(h('span', { class: 'av-bad' }, '⚠ Not run: '),
          'this pattern repeats a group that itself repeats, like (a+)+. On text that almost matches, the engine tries an exponential number of ways to split it and can freeze: a ReDoS (regular expression denial of service).');
        list.replaceChildren();
        return;
      }
      let re;
      try { re = new RegExp(found.source, `g${fixedFlags}${[...flags].join('')}`); } catch (err) {
        status.replaceChildren(h('span', { class: 'av-bad' }, `This pattern does not run here: ${err.message}`));
        return;
      }
      const matches = [];
      for (const m of value.matchAll(re)) {
        matches.push(m);
        if (matches.length > 500) break;
      }
      const parts = [];
      let at = 0;
      matches.forEach((m, k) => {
        parts.push(escapeForDisplay(value.slice(at, m.index)));
        parts.push(h('mark', { class: k % 2 ? 'alt' : '' }, m[0] ? escapeForDisplay(m[0]) : '​'));
        at = m.index + m[0].length;
      });
      parts.push(escapeForDisplay(value.slice(at)));
      view.replaceChildren(...parts);
      status.replaceChildren(matches.length
        ? h('strong', { class: 'av-ok' }, `${matches.length} match${matches.length === 1 ? '' : 'es'}`)
        : h('strong', { class: 'av-muted' }, 'No match'));
      list.replaceChildren(...matches.slice(0, MAX_LIST).filter((m) => m.length > 1).map((m) => h('div', { class: 'av-rx-match' },
        h('code', {}, m[0]),
        m.slice(1).map((g, gi) => h('span', { class: 'av-rx-group' }, `group ${gi + 1}: `, h('code', {}, g ?? '(none)'))))));
    }

    const flagBtns = [['i', 'ignore case'], ['m', 'multiline ^ $'], ['s', '. matches newline']].map(([f, label]) => {
      const b = h('button', {
        class: `av-pill-btn${flags.has(f) ? ' on' : ''}`, type: 'button', title: label,
        onClick: () => {
          flags.has(f) ? flags.delete(f) : flags.add(f);
          b.classList.toggle('on', flags.has(f));
          run();
        },
      }, `${f} · ${label}`);
      return b;
    });

    input.addEventListener('input', run);
    run();
    return h('div', { class: 'av-visual av-rx' },
      h('div', { class: 'av-visual-title' }, `🔎 This regular expression, piece by piece${found.lang === 'Python' ? ' (run with JavaScript\'s engine)' : ''}`),
      h('div', { class: 'av-rx-pattern' }, h('span', { class: 'av-muted' }, '/'), pieces, h('span', { class: 'av-muted' }, `/${found.flags}`)),
      explain,
      h('div', { class: 'av-rx-head' }, h('strong', {}, 'Try it'), h('div', { class: 'av-pills' }, flagBtns)),
      input, view, status, list);
  }

  AV.registerVisual({
    id: 'regex-tester',
    priority: 12,
    test: (text) => {
      const found = extract(text);
      return !!found && found.source.length >= 2 && META.test(found.source) && compiles(found.source, found.flags);
    },
    render,
  });

  AV.regexTester = { extract, tokenize };
})();
