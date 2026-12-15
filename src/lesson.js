/**
 * LearnVisual: lesson model.
 *
 * Locates the article on the page and segments it into sections (one per <h2>) and cards
 * (bounded by a reading-weight budget), producing the data model consumed by the player.
 */
(() => {
  const AV = globalThis.AV;

  // Soft per-card reading budget, roughly in characters. Code blocks that render a visual
  // carry extra weight so that cards with diagrams stay short.
  const CARD_BUDGET = 420;

  // Page chrome and host widgets that never belong in a card.
  const SKIP_SELECTOR = [
    'script', 'style', 'noscript', 'nav', 'aside', 'footer', 'form', 'button',
    '.breadcrumb-list', '[class*="pagination"]', '[class*="learning-path-nav"]',
  ].join(',');

  // Containers treated as atomic blocks rather than layout wrappers to descend into.
  const COMPONENT_SELECTOR = [
    '.highlightedarea', '.youtube-wrapper', '[widget-id]', '.code-scrollable',
    'pre', 'table', 'figure', 'img', 'iframe',
  ].join(',');

  // A <div> with any of these direct children is a layout wrapper and gets flattened.
  const BLOCK_CHILD = ':scope > p, :scope > ul, :scope > ol, :scope > h2, :scope > h3, :scope > code, :scope > pre, :scope > div, :scope > img';

  // Block-level code samples. The Academy renders them as <code class="code-scrollable"> outside
  // of paragraphs, so a bare <code> outside inline context is also treated as a block.
  const isCode = (el) => el.matches('code.code-scrollable, pre, code[class*="code"]') ||
    (el.tagName === 'CODE' && el.parentElement && !el.parentElement.matches('p, li, td, span, a, strong, em'));

  /**
   * Locates the lesson container and its title heading.
   *
   * Supported layouts:
   *  - Learning-path pages: `.learning-path-content-main-static`, titled by its first heading (<h2>).
   *  - Topic pages: the first <h1>, preferably inside <main>; its parent is the container.
   *
   * @returns {{container: Element, h1: Element, kind: 'learning-path'|'topic'} | null}
   */
  AV.findArticle = () => {
    const lp = document.querySelector('.learning-path-content-main-static');
    const lpTitle = lp?.querySelector(':scope > h1, :scope > h2, :scope > h3');
    if (lpTitle) return { container: lp, h1: lpTitle, kind: 'learning-path' };

    const h1 = document.querySelector('main h1') || document.querySelector('h1');
    if (h1) return { container: h1.parentElement, h1, kind: 'topic' };
    return null;
  };

  /** Returns the content blocks that follow the title, descending into layout wrappers. */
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

  /** Approximate reading cost of a block, used to decide where cards break. */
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
   * Builds the lesson model.
   *
   *   Lesson  = { title, sections: Section[], cards: Card[] }
   *   Section = { title, anchor?, cards: Card[] }
   *   Card    = { kind: 'content', nodes: Element[], section, sectionIndex, subtitle?,
   *               isSectionStart, nextCode: Map<Element, string|null> }
   *
   * Cards hold references to the live source nodes; the player clones them at render time.
   *
   * @param {{container: Element, h1: Element}} article  Result of AV.findArticle().
   * @param {{breakBefore?: (el: Element) => boolean}} [options]  Topic hook forcing a card break.
   */
  AV.buildLesson = ({ container, h1 }, { breakBefore } = {}) => {
    const title = AV.text(h1);
    const flat = flatten(container, h1);

    // Map each code block to the following block's text so visuals can avoid showing the same idea twice.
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

    // Single-section pages (e.g. learning-path chunks) take the page title rather than "Introduction".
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
