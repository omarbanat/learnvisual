/**
 * Learn Visual: interactive tables and charts (platform-agnostic block enhancer).
 *
 * Every lesson table becomes sortable by clicking a column header. When a table has a numeric
 * column, it also gets a bar chart view: pick the column to plot and sort the bars.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const MAX_CHART_ROWS = 40;
  const NOT_A_MEASURE = /^(year|date|id|#|no\.?|number|index|rank|version|code|port|zip)$/i;

  /**
   * Parses a table cell as a number: "1,234", "-3.5", "$12", "45%", "120 ms", "2.5k".
   * Returns null for text, ranges, dates and empty cells.
   */
  function toNumber(s) {
    const t = s.replace(/−/g, '-').replace(/\s+/g, ' ').trim();
    const m = t.match(/^([-+]?)\s*[$€£¥]?\s*(\d{1,3}(?:,\d{3})+|\d*\.?\d+)\s*([kKMB]\b|%|[a-zA-Zµ]{1,4})?$/);
    if (!m) return null;
    let n = parseFloat(m[2].replace(/,/g, ''));
    if (Number.isNaN(n)) return null;
    const scale = { k: 1e3, K: 1e3, M: 1e6, B: 1e9 }[m[3]];
    if (scale) n *= scale;
    return m[1] === '-' ? -n : n;
  }

  /** The table inside a block: the block itself, or a wrapper (figure, div) around one table. */
  function tableOf(el) {
    if (el.tagName === 'TABLE') return el;
    const tables = el.querySelectorAll('table');
    if (tables.length !== 1) return null;
    return AV.text(tables[0]).length >= AV.text(el).length * 0.8 ? tables[0] : null;
  }

  const rowsOf = (table) => [...table.rows].filter((r) => r.closest('table') === table);

  /**
   * Reads a table into { header: string[], body: HTMLTableRowElement[], numeric: number[] }.
   * `numeric` lists the columns where at least 60% of cells are numbers.
   */
  function parse(table) {
    const rows = rowsOf(table);
    if (rows.length < 2) return null;
    const headRow = table.tHead?.rows[0] ||
      ([...rows[0].cells].every((c) => c.tagName === 'TH') ? rows[0] : null);
    const header = headRow ? [...headRow.cells].map(AV.text) : [];
    const body = rows.filter((r) => r !== headRow && !r.closest('thead') && r.cells.length);
    const width = Math.max(header.length, ...body.map((r) => r.cells.length));
    // Merged cells break the column model: keep sorting off and skip the chart.
    const regular = body.every((r) => r.cells.length === width && [...r.cells].every((c) => c.colSpan === 1 && c.rowSpan === 1));
    const numeric = [];
    if (regular) {
      for (let c = 0; c < width; c++) {
        const vals = body.map((r) => AV.text(r.cells[c]));
        const nums = vals.filter((v) => toNumber(v) !== null).length;
        if (nums >= 2 && nums / vals.filter(Boolean).length >= 0.6) numeric.push(c);
      }
    }
    while (header.length < width) header.push(`Column ${header.length + 1}`);
    // Numbers that name rather than measure (years, IDs, ranks) sort fine but make poor bars.
    const plottable = numeric.filter((c) => !NOT_A_MEASURE.test(header[c].trim()));
    return { header, body, width, regular, numeric, plottable };
  }

  /** Index of the column that best names each row: the first text column, else the first that is not plotted. */
  const labelColumn = (t) => {
    for (let c = 0; c < t.width; c++) if (!t.numeric.includes(c)) return c;
    for (let c = 0; c < t.width; c++) if (!t.plottable.includes(c)) return c;
    return -1;
  };

  const fmt = (n) => (Math.abs(n) >= 1e4 ? n.toLocaleString() : String(Math.round(n * 100) / 100));

  /** Horizontal bar chart of one numeric column, with column and sort controls. */
  function BarChart(t) {
    const labelCol = labelColumn(t);
    let col = t.plottable[0];
    let order = 'original';
    const rows = t.body.map((r, i) => ({
      label: labelCol >= 0 ? AV.text(r.cells[labelCol]) : `Row ${i + 1}`,
      cells: [...r.cells].map(AV.text),
    }));

    const bars = h('div', { class: 'av-bars' });
    const note = h('div', { class: 'av-bars-note' });

    function paint() {
      const items = rows.map((r) => ({ label: r.label, raw: r.cells[col], v: toNumber(r.cells[col]) }))
        .filter((r) => r.v !== null);
      if (order === 'desc') items.sort((a, b) => b.v - a.v);
      if (order === 'asc') items.sort((a, b) => a.v - b.v);
      const max = Math.max(...items.map((r) => Math.abs(r.v)), 1e-9);
      const top = items.reduce((best, r) => (r.v > best.v ? r : best), items[0]);
      const low = items.reduce((best, r) => (r.v < best.v ? r : best), items[0]);
      bars.replaceChildren(...items.map((r) => {
        const fill = h('span', { class: `av-bar-fill${r.v < 0 ? ' neg' : ''}${r === top ? ' top' : ''}` });
        const row = h('div', { class: 'av-bar-row', title: `${r.label}: ${r.raw}` },
          h('span', { class: 'av-bar-label' }, r.label),
          h('span', { class: 'av-bar-track' }, fill),
          h('span', { class: 'av-bar-val' }, r.raw));
        // Grow from zero on the next frame so the bars animate in.
        requestAnimationFrame(() => { fill.style.width = `${(Math.abs(r.v) / max) * 100}%`; });
        return row;
      }));
      const skipped = rows.length - items.length;
      note.replaceChildren(
        items.length > 1 ? h('span', {}, 'Highest: ', h('strong', {}, top.label), ` (${top.raw}) · Lowest: `, h('strong', {}, low.label), ` (${low.raw})`) : null,
        skipped ? h('span', { class: 'av-muted' }, ` · ${skipped} row${skipped > 1 ? 's' : ''} without a number left out`) : null);
    }

    const colBtns = t.plottable.map((c) => h('button', {
      class: `av-pill-btn${c === col ? ' on' : ''}`, type: 'button',
      onClick: (e) => {
        col = c;
        colBtns.forEach((b) => b.classList.toggle('on', b === e.currentTarget));
        paint();
      },
    }, t.header[c]));
    const orders = [['original', 'Table order'], ['desc', 'High → low'], ['asc', 'Low → high']];
    const orderBtns = orders.map(([o, label]) => h('button', {
      class: `av-seg${o === order ? ' on' : ''}`, type: 'button',
      onClick: () => {
        order = o;
        orderBtns.forEach((b, j) => b.classList.toggle('on', orders[j][0] === o));
        paint();
      },
    }, label));

    paint();
    return h('div', { class: 'av-chart' },
      t.plottable.length > 1 ? h('div', { class: 'av-pills' }, colBtns) : null,
      h('div', { class: 'av-segs' }, orderBtns),
      bars, note);
  }

  /** Adds click-to-sort to the header cells of a cloned table. */
  function makeSortable(table, t) {
    const headRow = table.tHead?.rows[0] || rowsOf(table)[0];
    const body = rowsOf(table).filter((r) => r !== headRow && !r.closest('thead'));
    const parent = body[0]?.parentElement;
    if (!parent || body.some((r) => r.parentElement !== parent)) return;
    const original = [...body];
    let state = { col: -1, dir: 0 };
    [...headRow.cells].forEach((cell, c) => {
      cell.classList.add('av-sortable');
      cell.title = 'Click to sort';
      cell.addEventListener('click', () => {
        const dir = state.col === c ? (state.dir + 1) % 3 : 1; // asc → desc → original
        state = { col: c, dir };
        [...headRow.cells].forEach((x) => x.removeAttribute('data-sort'));
        if (dir) cell.dataset.sort = dir === 1 ? 'asc' : 'desc';
        const num = t.numeric.includes(c);
        const key = (r) => AV.text(r.cells[c]);
        const sorted = dir === 0 ? original : [...original].sort((a, b) => {
          const r = num
            ? (toNumber(key(a)) ?? -Infinity) - (toNumber(key(b)) ?? -Infinity)
            : key(a).localeCompare(key(b), undefined, { numeric: true, sensitivity: 'base' });
          return dir === 1 ? r : -r;
        });
        parent.append(...sorted);
      });
    });
  }

  function render(clone, source) {
    const t = parse(tableOf(source));
    const table = tableOf(clone);
    table.classList.add('av-table');
    const sortable = t.regular && t.body.length >= 3;
    if (sortable) makeSortable(table, t);
    const tableView = h('div', { class: 'av-table-wrap' }, clone);
    const chartable = t.plottable.length && t.body.length >= 2 && t.body.length <= MAX_CHART_ROWS;
    if (!chartable) {
      return sortable
        ? h('div', { class: 'av-table-box' }, h('div', { class: 'av-table-hint' }, '↕ Click a column header to sort'), tableView)
        : tableView;
    }

    const chartView = BarChart(t);
    const views = [['chart', '📊 Chart'], ['table', '▦ Table']];
    const show = (v) => {
      chartView.hidden = v !== 'chart';
      tableView.hidden = v !== 'table';
      viewBtns.forEach((b, j) => b.classList.toggle('on', views[j][0] === v));
    };
    const viewBtns = views.map(([v, label]) => h('button', { class: 'av-seg', type: 'button', onClick: () => show(v) }, label));
    const el = h('div', { class: 'av-visual av-tablechart' },
      h('div', { class: 'av-visual-head' },
        h('div', { class: 'av-visual-title' }, '📊 This table as a chart'),
        h('div', { class: 'av-segs' }, viewBtns)),
      chartView, tableView);
    show('chart');
    return el;
  }

  AV.registerEnhancer({
    id: 'table-chart',
    priority: 10,
    test: (el) => {
      const table = tableOf(el);
      return !!table && rowsOf(table).length >= 2 && !table.querySelector('table');
    },
    render,
  });

  AV.tableChart = { toNumber, parse };
})();
