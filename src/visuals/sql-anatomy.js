/**
 * Learn Visual: SQL query anatomy (platform-agnostic visual).
 *
 * Splits a SQL statement into its clauses, explains each one on click, plays the order in which
 * the database actually evaluates them, and flags injection tricks: always-true conditions,
 * UNION, comments that cut the query short, and unbalanced quotes.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const STARTER = /^\s*(SELECT\b[\s\S]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+[\w."`\[\]]+\s+SET\b|DELETE\s+FROM\b)/i;

  // Clause keywords, longest first so that "UNION ALL" wins over "UNION".
  const CLAUSES = [
    ['UNION ALL', 'union'], ['UNION', 'union'], ['INSERT INTO', 'insert'], ['DELETE FROM', 'delete'],
    ['GROUP BY', 'group'], ['ORDER BY', 'order'],
    ['LEFT OUTER JOIN', 'join'], ['RIGHT OUTER JOIN', 'join'], ['FULL OUTER JOIN', 'join'],
    ['INNER JOIN', 'join'], ['LEFT JOIN', 'join'], ['RIGHT JOIN', 'join'], ['FULL JOIN', 'join'], ['CROSS JOIN', 'join'], ['JOIN', 'join'],
    ['SELECT', 'select'], ['FROM', 'from'], ['WHERE', 'where'], ['HAVING', 'having'], ['LIMIT', 'limit'], ['OFFSET', 'limit'],
    ['ON', 'on'], ['VALUES', 'values'], ['UPDATE', 'update'], ['SET', 'set'],
  ];

  const TAUTOLOGY = /\bOR\s+(?:(\d+)\s*=\s*\1|'([^']*)'\s*=\s*'\2'|"([^"]*)"\s*=\s*"\3"|TRUE)\b|\bOR\s+'[^']*'\s*=\s*'[^']*(?:'|$)/i;

  const INFO = {
    select: (body) => [
      'Which columns come back. ',
      /^\s*\*\s*$/.test(body) ? 'The * means every column.' : null,
      /\bNULL\b/i.test(body) ? ' NULL fits any column type, which is why injected UNION queries use it to match the column count.' : null,
    ],
    from: () => 'Which table the rows are read from.',
    where: (body) => [
      'Filters the rows: only rows where this condition is true come back. ',
      TAUTOLOGY.test(body) ? h('span', { class: 'av-bad' }, '⚠ This has an always-true OR, so every row matches and the filter does nothing.') : null,
    ],
    union: () => [
      'Glues the results of a second SELECT onto the first. Both must return the same number of columns, with compatible types. ',
      h('span', { class: 'av-bad' }, '⚠ In an injection, UNION is how attackers read data from tables the app never meant to show.'),
    ],
    join: () => 'Combines rows from another table, matched by the ON condition.',
    on: () => 'The condition that pairs rows from the two joined tables.',
    group: () => 'Collapses rows with the same value into one group, so COUNT, SUM and AVG work per group.',
    having: () => 'Filters groups, after GROUP BY. WHERE filters rows before grouping.',
    order: (body) => [
      'Sorts the results. ',
      /^\s*\d+/.test(body) ? 'A number sorts by that column position. Attackers raise it (ORDER BY 1, 2, 3…) until it errors, to count the columns.' : null,
    ],
    limit: () => 'Caps how many rows come back, or skips some (OFFSET).',
    insert: () => 'Adds a new row to this table.',
    values: () => 'The data for the new row, one value per column.',
    update: () => 'Changes rows that already exist in this table.',
    set: () => 'The new values for the chosen columns.',
    delete: () => 'Removes rows from this table. Without WHERE it removes every row.',
    comment: () => [
      'A comment: the database ignores everything from here to the end of the line. ',
      h('span', { class: 'av-bad' }, '⚠ Injected comments cut off the rest of the developer\'s query, such as a password check.'),
    ],
  };

  // The order a database logically evaluates clauses, which differs from the written order.
  const EXEC_ORDER = ['from', 'join', 'on', 'where', 'group', 'having', 'select', 'union', 'order', 'limit'];
  const EXEC_NOTE = {
    from: 'First the database finds the table.',
    join: 'It brings in the joined table…',
    on: '…and pairs up matching rows.',
    where: 'It throws away rows that fail the condition.',
    group: 'It groups the remaining rows.',
    having: 'It throws away groups that fail the condition.',
    select: 'Only now does it pick the columns to return.',
    union: 'It appends the second query\'s rows.',
    order: 'It sorts what is left.',
    limit: 'Finally it cuts the list down.',
  };

  /**
   * Tokenises one statement into clauses, outside string literals. Returns
   * { clauses: [{kw, kind, body}], comment: string|null, openQuote: boolean }.
   */
  function parse(sql) {
    const marks = [];
    let quote = null;
    let comment = null;
    for (let i = 0; i < sql.length; i++) {
      const ch = sql[i];
      if (quote) {
        if (ch === quote) {
          if (sql[i + 1] === quote) i++;
          else quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
      if ((ch === '-' && sql[i + 1] === '-') || ch === '#' || (ch === '/' && sql[i + 1] === '*')) {
        comment = { at: i, text: sql.slice(i) };
        break;
      }
      if (!/[A-Za-z]/.test(ch) || /[\w.]/.test(sql[i - 1] || ' ')) continue;
      const rest = sql.slice(i);
      const hit = CLAUSES.find(([kw]) => new RegExp(`^${kw.replace(/ /g, '\\s+')}\\b`, 'i').test(rest));
      if (!hit) continue;
      const len = rest.match(new RegExp(`^${hit[0].replace(/ /g, '\\s+')}`, 'i'))[0].length;
      marks.push({ at: i, len, kw: rest.slice(0, len).replace(/\s+/g, ' ').toUpperCase(), kind: hit[1] });
      i += len - 1;
    }
    const end = comment ? comment.at : sql.length;
    const clauses = marks.map((m, j) => ({
      kw: m.kw, kind: m.kind, body: sql.slice(m.at + m.len, j + 1 < marks.length ? marks[j + 1].at : end).trim(),
    }));
    return { clauses, comment: comment?.text.trim() || null, openQuote: !!quote };
  }

  // A line that opens a statement. The full statement must still match STARTER.
  const LINE_START = /^\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b/i;

  /**
   * Splits a code block into SQL statements, at most three. A statement starts on its own line and
   * runs until a semicolon, a blank line, or the next line that opens a statement once this one
   * is complete (so a SELECT whose FROM sits on the next line stays whole).
   */
  function statements(text) {
    const out = [];
    let cur = null;
    const flush = () => { if (cur) out.push(cur.replace(/;\s*$/, '')); cur = null; };
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) { flush(); continue; }
      if (LINE_START.test(line) && (!cur || STARTER.test(cur))) { flush(); cur = line; }
      else if (cur) cur += `\n${line}`;
      if (cur && /;$/.test(cur)) flush();
    }
    flush();
    return out.filter((s) => STARTER.test(s)).slice(0, 3);
  }

  function Anatomy(sql) {
    const { clauses, comment, openQuote } = parse(sql);
    const explain = h('div', { class: 'av-ua-explain' }, 'Click any clause to see what it does.');
    const chips = [];

    const chip = (kind, kw, body) => {
      const el = h('button', { class: `av-sql-chip k-${kind}`, type: 'button' },
        kw ? h('span', { class: 'av-sql-kw' }, kw) : null,
        body ? h('span', { class: 'av-sql-body' }, body) : null);
      el.addEventListener('click', () => {
        stop();
        select(el);
        explain.replaceChildren(h('strong', {}, `${kw || 'Comment'}: `), ...[].concat(INFO[kind](body || '')).filter(Boolean));
      });
      el.dataset.kind = kind;
      chips.push(el);
      return el;
    };
    const select = (el) => chips.forEach((c) => c.classList.toggle('active', c === el));

    const row = h('div', { class: 'av-sql-row' },
      clauses.map((c) => chip(c.kind, c.kw, c.body)),
      comment ? chip('comment', null, comment) : null);

    const warnings = [];
    if (clauses.some((c) => c.kind === 'where' && TAUTOLOGY.test(c.body))) warnings.push('an always-true condition');
    if (clauses.some((c) => c.kind === 'union')) warnings.push('a UNION');
    if (comment) warnings.push('a comment that cuts the query short');
    if (openQuote) warnings.push('an unclosed quote');

    let timer = null;
    const stop = () => { clearInterval(timer); timer = null; row.classList.remove('playing'); };
    const order = chips.filter((c) => EXEC_ORDER.includes(c.dataset.kind))
      .sort((a, b) => EXEC_ORDER.indexOf(a.dataset.kind) - EXEC_ORDER.indexOf(b.dataset.kind));
    function play() {
      stop();
      let i = 0;
      row.classList.add('playing');
      const step = () => {
        if (i >= order.length) { stop(); explain.replaceChildren('That is the order the database runs it: written order and run order differ.'); return; }
        const el = order[i];
        select(el);
        el.classList.add('seen');
        explain.replaceChildren(h('strong', {}, `${i + 1}. ${el.querySelector('.av-sql-kw').textContent}: `), EXEC_NOTE[el.dataset.kind]);
        i++;
      };
      chips.forEach((c) => c.classList.remove('seen'));
      step();
      timer = setInterval(step, 1400);
    }

    const isSelect = clauses[0]?.kind === 'select' && order.length > 2;
    return h('div', { class: 'av-sql-stmt' },
      row,
      warnings.length ? h('div', { class: 'av-sql-warn' }, `⚠ Injection signs: ${warnings.join(', ')}.`) : null,
      explain,
      isSelect ? h('div', { class: 'av-row-btns' },
        h('button', { class: 'av-btn small', type: 'button', onClick: play }, '▶ Show the order the database runs it')) : null);
  }

  function render(text) {
    return h('div', { class: 'av-visual av-sql' },
      h('div', { class: 'av-visual-title' }, '🧩 Anatomy of this query'),
      statements(text).map(Anatomy));
  }

  AV.registerVisual({
    id: 'sql-anatomy',
    priority: 15,
    test: (text) => statements(text).some((s) => parse(s).clauses.length >= 2),
    render,
  });

  AV.sqlAnatomy = { parse, statements };
})();
