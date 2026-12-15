// Splits an Academy article into sections and bite-sized cards.
(() => {
  const AV = globalThis.AV;

  // A card is "full" once it holds about this much reading weight.
  const CARD_BUDGET = 420;

  const SKIP_SELECTOR = [
    'script', 'style', 'noscript', 'nav', 'aside', 'footer', 'form', 'button',
    '.breadcrumb-list', '[class*="pagination"]', '[class*="learning-path-nav"]',
  ].join(',');

  // Elements kept whole (not flattened) even though they are <div>s.
  const COMPONENT_SELECTOR = [
    '.highlightedarea', '.youtube-wrapper', '[widget-id]', '.code-scrollable',
    'pre', 'table', 'figure', 'img', 'iframe',
  ].join(',');

  const BLOCK_CHILD = ':scope > p, :scope > ul, :scope > ol, :scope > h2, :scope > h3, :scope > code, :scope > pre, :scope > div, :scope > img';

  const isCode = (el) => el.matches('code.code-scrollable, pre, code[class*="code"]') ||
    (el.tagName === 'CODE' && el.parentElement && !el.parentElement.matches('p, li, td, span, a, strong, em'));

  /**
   * Find the lesson text and its title heading. Two layouts exist:
   *  - Learning-path pages: <div class="learning-path-content-main-static"><h2>Title</h2><p>…
   *  - Topic pages:         <main> … <h1>Title</h1><p>…
   */
  AV.findArticle = () => {
    const lp = document.querySelector('.learning-path-content-main-static');
    const lpTitle = lp?.querySelector(':scope > h1, :scope > h2, :scope > h3');
    if (lpTitle) return { container: lp, h1: lpTitle, kind: 'learning-path' };

    const h1 = document.querySelector('main h1') || document.querySelector('h1');
    if (h1) return { container: h1.parentElement, h1, kind: 'topic' };
    return null;
  };

  function flatten(container, h1) {
    const out = [];
    let seenH1 = false;
    const walk = (parent, top) => {
      for (const el of parent.children) {
        if (top && !seenH1) {
          if (el === h1) seenH1 = true;
          continue;
        }
        if (el.matches(SKIP_SELECTOR)) continue;
        const wrapper = (el.tagName === 'DIV' || el.tagName === 'SECTION') &&
          !el.matches(COMPONENT_SELECTOR) && el.querySelector(BLOCK_CHILD);
        if (wrapper) walk(el, false);
        else out.push(el);
      }
    };
    walk(container, true);
    return out;
  }

  function weightOf(el) {
    if (isCode(el)) return 70 + (AV.visualsFor(AV.text(el)).length ? 320 : 0);
    if (el.tagName === 'IMG' || el.querySelector?.('img')) return 220;
    if (el.matches('.youtube-wrapper') || el.querySelector?.('iframe')) return 120;
    if (el.matches('[widget-id]')) return 0;
    return AV.text(el).length;
  }

  const isProse = (el) => /^(P|UL|OL)$/.test(el.tagName);
  const endsWithColon = (el) => !!el && /:$/.test(AV.text(el));

  /**
   * Lesson = { title, sections: [{title, cards}], cards: [Card] }
   * Card   = { kind: 'content', nodes: [Element], section, sectionIndex, subtitle?, isSectionStart }
   */
  AV.buildLesson = ({ container, h1 }, { breakBefore } = {}) => {
    const title = AV.text(h1);
    const flat = flatten(container, h1);

    // Remember the code text that follows each code block (visuals use it to avoid duplication).
    const codes = flat.filter(isCode);
    const nextCode = new Map(codes.map((c, i) => [c, codes[i + 1] ? AV.text(codes[i + 1]) : null]));

    const sections = [];
    let section = { title: 'Introduction', cards: [] };
    sections.push(section);
    let card = null;
    let weight = 0;

    const newCard = (subtitle) => {
      card = { kind: 'content', nodes: [], section, subtitle, nextCode };
      section.cards.push(card);
      weight = 0;
    };

    for (const el of flat) {
      const tag = el.tagName;
      if (tag === 'H2') {
        section = { title: AV.text(el), anchor: el, cards: [] };
        sections.push(section);
        card = null;
        continue;
      }
      if (/^H[3-6]$/.test(tag)) {
        newCard(AV.text(el));
        continue;
      }
      const prev = card?.nodes[card.nodes.length - 1];
      if (!card) newCard();
      else if (isProse(el) && card.nodes.length && !endsWithColon(prev) && breakBefore?.(el)) newCard();
      else if (isProse(el) && weight >= CARD_BUDGET && !endsWithColon(prev)) newCard();
      card.nodes.push(el);
      weight += weightOf(el);
    }

    // A page with no sub-headings is one section, named after the page.
    if (sections.length === 1) sections[0].title = title;

    const kept = sections.filter((s) => s.cards.some((c) => c.nodes.length));
    const cards = [];
    kept.forEach((s, si) => {
      s.cards = s.cards.filter((c) => c.nodes.length || c.subtitle);
      s.cards.forEach((c, ci) => {
        c.sectionIndex = si;
        c.isSectionStart = ci === 0;
        cards.push(c);
      });
    });
    return { title, sections: kept, cards };
  };

  AV.isCodeBlock = isCode;
})();
