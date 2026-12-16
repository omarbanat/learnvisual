/**
 * Learn Visual: key-terms flashcards (platform-agnostic practice card).
 *
 * Collects the terms a lesson puts in bold and turns each into a fill-in-the-blank card: the
 * sentence it appears in, with the term hidden. The learner recalls it, flips the card, and sorts
 * it into "knew it" or "review again" until the deck is cleared.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const MIN_TERMS = 3;
  const MAX_TERMS = 12;
  // Bold labels that introduce a callout rather than name a concept.
  const LABELS = /^(note|tip|warning|important|caution|example|hint|info|remember|summary|solution|answer|step \d+|danger)\b/i;

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** The sentence of `text` that contains `term`, trimmed to a readable length. */
  function sentenceWith(text, term) {
    const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) || [text];
    let s = (sentences.find((x) => x.includes(term)) || text).trim();
    if (s.length > 240) {
      const at = s.indexOf(term);
      const from = Math.max(0, at - 110);
      s = `${from ? '…' : ''}${s.slice(from, from + 220).trim()}…`;
    }
    return s;
  }

  /** Returns [{ term, clue }] for the lesson's bolded terms, in reading order. */
  function collect(lesson) {
    const seen = new Set();
    const out = [];
    for (const card of lesson.cards) {
      for (const node of card.nodes || []) {
        const terms = node.matches?.('strong, b, dfn') ? [node] : [...(node.querySelectorAll?.('strong, b, dfn') || [])];
        for (const el of terms) {
          const term = AV.text(el).replace(/[:.,;]$/, '');
          const key = term.toLowerCase();
          const block = el.closest('p, li, dd, td') || node;
          const text = AV.text(block);
          if (term.length < 3 || term.length > 40 || term.split(' ').length > 5 || LABELS.test(term) || seen.has(key)) continue;
          // The term must be part of a sentence, not the whole block (a bold heading or label).
          if (text.length < term.length + 30) continue;
          const sentence = sentenceWith(text, term);
          const blank = sentence.replace(new RegExp(escapeRe(term), 'g'), '_____');
          if (blank === sentence) continue;
          seen.add(key);
          out.push({ term, clue: blank, section: card.section?.title });
          if (out.length >= MAX_TERMS) return out;
        }
      }
    }
    return out;
  }

  /** Flashcard deck with flip, "knew it" / "again" sorting and a progress bar. */
  function Deck(items) {
    let queue = items.map((_, i) => i);
    let known = new Set();
    let flipped = false;

    const progress = h('div', { class: 'av-fc-progress' }, h('span'));
    const count = h('div', { class: 'av-fc-count' });
    const face = h('div', { class: 'av-fc-card', role: 'button', tabindex: '0' });
    const controls = h('div', { class: 'av-row-btns av-fc-btns' });

    const flip = () => { flipped = !flipped; paint(); };
    face.addEventListener('click', flip);
    face.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); flip(); }
    });

    function answer(knew) {
      const i = queue.shift();
      if (knew) known.add(i);
      else queue.push(i); // see it again at the end of the deck
      flipped = false;
      paint();
    }

    function restart(shuffle) {
      queue = items.map((_, i) => i);
      if (shuffle) queue.sort(() => Math.random() - 0.5);
      known = new Set();
      flipped = false;
      paint();
    }

    function paint() {
      progress.firstChild.style.width = `${(known.size / items.length) * 100}%`;
      count.textContent = `${known.size} of ${items.length} known`;
      if (!queue.length) {
        face.className = 'av-fc-card done';
        face.replaceChildren(h('div', { class: 'av-fc-big' }, '🎉'), h('div', {}, `All ${items.length} terms cleared.`));
        controls.replaceChildren(
          h('button', { class: 'av-btn primary', type: 'button', onClick: () => restart(true) }, '🔀 Shuffle and go again'));
        return;
      }
      const item = items[queue[0]];
      face.className = `av-fc-card${flipped ? ' flipped' : ''}`;
      face.replaceChildren(flipped
        ? h('div', { class: 'av-fc-face' }, h('div', { class: 'av-fc-kicker' }, 'Answer'), h('div', { class: 'av-fc-term' }, item.term), h('div', { class: 'av-fc-clue' }, item.clue.replace(/_____/g, item.term)))
        : h('div', { class: 'av-fc-face' }, h('div', { class: 'av-fc-kicker' }, item.section ? `Fill the blank · ${item.section}` : 'Fill the blank'), h('div', { class: 'av-fc-clue' }, item.clue), h('div', { class: 'av-fc-tap' }, 'Think of the answer, then click to flip')));
      controls.replaceChildren(...(flipped
        ? [h('button', { class: 'av-btn', type: 'button', onClick: () => answer(false) }, '↻ Review again'),
          h('button', { class: 'av-btn primary', type: 'button', onClick: () => answer(true) }, '✓ I knew it')]
        : [h('button', { class: 'av-btn primary', type: 'button', onClick: flip }, 'Show answer'),
          h('button', { class: 'av-btn ghost', type: 'button', onClick: () => restart(true) }, '🔀 Shuffle')]));
    }

    paint();
    return h('div', { class: 'av-fc' }, h('div', { class: 'av-fc-top' }, count, progress), face, controls);
  }

  /** A practice card for the player, or null when the lesson bolds too few terms. */
  AV.keyTermsCard = (lesson) => {
    const items = collect(lesson);
    if (items.length < MIN_TERMS) return null;
    return {
      kind: 'custom',
      sectionTitle: 'Practice',
      subtitle: `Key terms (${items.length})`,
      intro: 'Quick recall check: each card hides a term from the lesson. Say it in your head, then flip.',
      render: () => Deck(items),
    };
  };

  AV.flashcards = { collect };
})();
