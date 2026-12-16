/**
 * Learn Visual: multiple-choice quiz component.
 *
 * Renders a self-scoring quiz with immediate per-question feedback and an explanation. Holds no
 * state beyond the rendered DOM; completion is reported through the optional callback.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  /**
   * @param {Array<{q: string, code?: string, options: string[], answer: number, why: string}>} questions
   *        `answer` is the index of the correct option; `why` is shown once the question is answered.
   * @param {{onComplete?: (correct: number, total: number) => void}} [options]
   * @returns {HTMLElement}
   */
  AV.Quiz = function Quiz(questions, { onComplete } = {}) {
    let answered = 0;
    let correct = 0;
    const score = h('div', { class: 'av-quiz-score' });
    const updateScore = () => {
      score.textContent = `${correct} / ${questions.length} correct${answered === questions.length ? (correct === questions.length ? ' 🏆 Perfect!' : ' (try the playground and come back)') : ''}`;
    };
    updateScore();

    const items = questions.map((item, qi) => {
      const why = h('div', { class: 'av-quiz-why' });
      const buttons = item.options.map((opt, oi) => h('button', {
        class: 'av-quiz-opt', type: 'button',
        onClick: () => {
          if (wrap.classList.contains('done')) return;
          wrap.classList.add('done');
          answered += 1;
          const ok = oi === item.answer;
          if (ok) correct += 1;
          buttons[item.answer].classList.add('right');
          if (!ok) buttons[oi].classList.add('wrong');
          why.replaceChildren(h('strong', {}, ok ? '✓ Correct. ' : '✗ Not quite. '), item.why);
          why.classList.add('show', ok ? 'ok' : 'bad');
          updateScore();
          if (answered === questions.length) onComplete?.(correct, questions.length);
        },
      }, h('span', { class: 'av-quiz-letter' }, 'ABCD'[oi]), h('span', { class: 'av-mono-ish' }, opt)));
      const wrap = h('div', { class: 'av-quiz-q' },
        h('div', { class: 'av-quiz-num' }, `Q${qi + 1}`),
        h('div', { class: 'av-quiz-text' }, item.q),
        item.code ? h('pre', { class: 'av-file' }, item.code) : null,
        h('div', { class: 'av-quiz-opts' }, buttons),
        why);
      return wrap;
    });

    return h('div', { class: 'av-quiz' }, score, items);
  };
})();
