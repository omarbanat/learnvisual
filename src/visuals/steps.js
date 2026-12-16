/**
 * Learn Visual: step-by-step walkthrough (platform-agnostic block enhancer).
 *
 * A numbered list of instructions becomes a timeline. "Walk me through" focuses one step at a
 * time, and each step can be ticked off as done.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const items = (ol) => [...ol.children].filter((li) => li.tagName === 'LI');

  function render(clone) {
    const steps = items(clone);
    let cur = -1;

    const counter = h('span', { class: 'av-steps-count' });
    const prev = h('button', { class: 'av-btn small', type: 'button', onClick: () => go(cur - 1) }, '← Prev');
    const next = h('button', { class: 'av-btn small primary', type: 'button', onClick: () => go(cur + 1) });
    const all = h('button', { class: 'av-btn small ghost', type: 'button', onClick: () => go(-1) }, 'Show all');

    const rows = steps.map((li, i) => {
      const check = h('button', {
        class: 'av-step-check', type: 'button', title: 'Mark as done', 'aria-pressed': 'false',
        onClick: (e) => {
          e.stopPropagation();
          const done = row.classList.toggle('done');
          check.setAttribute('aria-pressed', String(done));
          paint();
        },
      }, '✓');
      const body = h('div', { class: 'av-step-body' }, ...li.childNodes);
      const row = h('li', { class: 'av-step', onClick: () => go(i) },
        h('span', { class: 'av-step-num' }, i + 1), body, check);
      return row;
    });
    const list = h('ol', { class: 'av-steps' }, rows);

    function paint() {
      const walking = cur >= 0;
      el.classList.toggle('walking', walking);
      rows.forEach((r, i) => {
        r.classList.toggle('now', i === cur);
        r.classList.toggle('past', walking && i < cur);
      });
      const done = rows.filter((r) => r.classList.contains('done')).length;
      counter.textContent = walking
        ? `Step ${cur + 1} of ${rows.length}`
        : `${rows.length} steps${done ? ` · ${done} done` : ''}`;
      prev.hidden = !walking;
      all.hidden = !walking;
      prev.disabled = cur <= 0;
      next.textContent = !walking ? '▶ Walk me through' : cur === rows.length - 1 ? '✓ Done' : 'Next step →';
    }

    function go(i) {
      if (i >= rows.length) {
        rows.forEach((r) => r.classList.add('done'));
        i = -1;
      }
      cur = Math.max(-1, i);
      paint();
      rows[cur]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    const el = h('div', { class: 'av-steps-box' },
      list,
      h('div', { class: 'av-steps-bar' }, counter, h('span', { class: 'av-steps-btns' }, all, prev, next)));
    paint();
    return el;
  }

  AV.registerEnhancer({
    id: 'steps',
    priority: 5,
    test: (el) => {
      if (el.tagName !== 'OL') return false;
      const li = items(el);
      // Long items are reference lists rather than instructions, and nested lists are outlines.
      return li.length >= 3 && li.length <= 15 && li.every((x) => AV.text(x).length <= 500) && !el.querySelector('ol ol, ul ol');
    },
    render,
  });
})();
