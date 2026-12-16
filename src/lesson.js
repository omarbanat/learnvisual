/**
 * Learn Visual: lesson model.
 *
 * Locates the article on the page and segments it into sections (one per <h2>) and cards
 * (bounded by a reading-weight budget), producing the data model consumed by the player.
 */
(() => {
  const AV = globalThis.AV;

  // Soft per-card reading budget, roughly in characters. Code blocks that render a visual
  // carry extra weight so that cards with diagrams stay short.
  const CARD_BUDGET = 420;

  // Minimum prose, in characters, for a page to count as a lesson. Keeps the launcher off
  // landing pages, course catalogues and dashboards.
  const MIN_PROSE = 500;

  // Page chrome and host widgets that never belong in a card. Platforms add their own.
  const BASE_SKIP = [
    'script', 'style', 'noscript', 'template', 'nav', 'aside', 'footer', 'form', 'button',
    '.breadcrumb-list', '[class*="pagination"]', '[class*="learning-path-nav"]',
    '[hidden]',
  ].join(',');

  // Containers treated as atomic blocks rather than layout wrappers to descend into.
  const BASE_COMPONENTS = [
    '.highlightedarea', '.youtube-wrapper', '[widget-id]', '.code-scrollable',
    'pre', 'table', 'figure', 'img', 'iframe', 'video',
  ].join(',');

  // A <div> with any of these direct children is a layout wrapper and gets flattened.
  const BLOCK_CHILD = ':scope > p, :scope > ul, :scope > ol, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > code, :scope > pre, :scope > div, :scope > section, :scope > img, :scope > table, :scope > blockquote, :scope > figure';

  const withExtra = (base, extra) => (extra ? `${base},${extra}` : base);
  const skipSelector = () => withExtra(BASE_SKIP, AV.platform?.skip);
  // Callout boxes stay whole so the player can style them as one callout.
  const componentSelector = () => [BASE_COMPONENTS, AV.platform?.components, AV.platform?.code, AV.platform?.callout]
    .filter(Boolean).join(',');

  // Block-level code samples. A bare <code> outside inline context is also treated as a block,
  // which covers sites (the Academy among them) that render samples as <code> outside paragraphs.
  const isCode = (el) => el.matches(withExtra('pre, code.code-scrollable, code[class*="code"]', AV.platform?.code)) ||
    (el.tagName === 'CODE' && el.parentElement && !el.parentElement.matches('p, li, td, span, a, strong, em, pre'));

  /** Heading text without permalink glyphs such as "¶" or "#". */
  AV.headingText = (el) => AV.text(el).replace(/\s*(?:[¶#§🔗]|permalink)\s*$/i, '').trim();

  /** Characters of prose (paragraphs, list items, code) inside an element. */
  function proseLength(el) {
    let n = 0;
    for (const b of el.querySelectorAll('p, li, pre, blockquote, dd')) {
      if (b.closest('nav, aside, footer, header, [role="navigation"], [aria-hidden="true"]')) continue;
      n += b.tagName === 'LI' ? Math.min(AV.text(b).length, 200) : AV.text(b).length;
    }
    return n;
  }

  const first = (selectors, root = document) => {
    for (const sel of selectors || []) {
      try {
        const el = root.querySelector(sel);
        if (el) return el;
      } catch (_) { /* invalid selector in an adapter: try the next one */ }
    }
    return null;
  };

  /** A detached <h1> holding the document title, for pages whose title is not a heading. */
  const titleFromDocument = () => AV.h('h1', {}, document.title.split(/\s+[|–—-]\s+/)[0].trim() || 'Lesson');

  /** Title element: an adapter selector, the container's first <h1>, the page's, or the tab title. */
  function findTitle(container, platform) {
    return first(platform?.title) ||
      container.querySelector('h1') ||
      document.querySelector('main h1, [role="main"] h1, article h1') ||
      document.querySelector('h1') ||
      titleFromDocument();
  }

  /**
   * Finds the densest block of prose on the page: the deepest element holding at least 85% of
   * the page's prose. Prose in navigation, headers, footers and sidebars is not counted, so the
   * result is the lesson body on most article layouts.
   */
  function densestBlock() {
    const score = new Map();
    let total = 0;
    for (const b of document.body.querySelectorAll('p, li, pre, blockquote')) {
      if (b.closest('nav, aside, footer, header, [role="navigation"], [role="complementary"], [aria-hidden="true"], #learnvisual-host')) continue;
      const len = AV.text(b).length;
      const w = b.tagName === 'P' ? len : b.tagName === 'PRE' ? Math.min(len, 300) + 80 : Math.min(len, 200) * 0.6;
      if (w < 20) continue;
      total += w;
      for (let a = b.parentElement; a && a !== document.body; a = a.parentElement) score.set(a, (score.get(a) || 0) + w);
    }
    if (total < MIN_PROSE) return null;
    let best = null;
    let depth = -1;
    for (const [el, s] of score) {
      if (s < total * 0.85) continue;
      let d = 0;
      for (let a = el; a; a = a.parentElement) d++;
      if (d > depth) { best = el; depth = d; }
    }
    return best;
  }

  /** Builds a detached article from transcript cues, grouped into paragraphs. */
  function fromTranscript({ container, cue }, platform) {
    const root = (container && first([container])) || document;
    // Innermost matches only, so a selector list naming both a cue and its text span counts it once.
    const cues = [...root.querySelectorAll(cue)].filter((el) => !el.querySelector(cue)).map(AV.text).filter(Boolean);
    if (cues.join(' ').length < MIN_PROSE) return null;
    const box = AV.h('div', { class: 'av-transcript' });
    let buf = '';
    for (const c of cues) {
      buf += (buf ? ' ' : '') + c;
      if (buf.length >= CARD_BUDGET * 0.9 && /[.!?]["')\]]?$/.test(buf)) { box.append(AV.h('p', {}, buf)); buf = ''; }
    }
    if (buf) box.append(AV.h('p', {}, buf));
    const titleEl = first(platform.title);
    const h1 = titleEl ? AV.h('h1', {}, AV.headingText(titleEl)) : titleFromDocument();
    return { container: box, h1, kind: 'transcript', synthetic: true };
  }

  /**
   * Locates the lesson container and its title heading on the current page.
   *
   * Order: the platform adapter's own find(), its container selectors, its video transcript,
   * then (unless the adapter turns it off) the densest block of prose on the page. The title
   * may sit outside the container, as on sites that put it in a page header.
   *
   * @returns {{container: Element, h1: Element, kind: string, synthetic?: boolean} | null}
   *   `synthetic` marks a container built by Learn Visual (a transcript) rather than found on the page.
   */
  AV.findArticle = () => {
    const platform = (AV.platform = AV.platformFor(location));
    if (platform?.find) return platform.find();

    for (const sel of platform?.container || []) {
      let els;
      try { els = document.querySelectorAll(sel); } catch (_) { continue; }
      const el = [...els].find((e) => proseLength(e) >= MIN_PROSE);
      if (el) return { container: el, h1: findTitle(el, platform), kind: 'article' };
    }
    if (platform?.transcript) {
      const t = fromTranscript(platform.transcript, platform);
      if (t) return t;
    }
    // Pages of a supported site that no adapter claims (catalogues, dashboards) get no player.
    if (!platform?.heuristic) return null;
    const block = densestBlock();
    return block ? { container: block, h1: findTitle(block, platform), kind: 'article' } : null;
  };

  /**
   * Returns the content blocks of the lesson, descending into layout wrappers.
   *
   * When the title is a direct child of the container (the Academy's layout), everything before
   * it is page chrome and is skipped. When it sits in a header wrapper inside the container, that
   * wrapper is skipped if it holds little besides the title. A title outside the container is
   * simply never reached.
   */
  // Blocks with neither text nor media: dividers, spacers, metadata and empty paragraphs.
  const MEDIA = 'img, svg, video, iframe, canvas, picture, object';
  const isEmpty = (el) => /^(HR|BR|META|LINK)$/.test(el.tagName) ||
    (!AV.text(el) && !el.matches(MEDIA) && !el.querySelector(MEDIA));

  function flatten(container, h1) {
    const out = [];
    const skip = skipSelector();
    const components = componentSelector();
    const direct = h1.parentElement === container;
    let seenH1 = !direct;
    const walk = (parent, top) => {
      for (const el of parent.children) {
        if (top && !seenH1) {
          if (el === h1) seenH1 = true;
          continue;
        }
        if (el === h1 || el.matches(skip)) continue;
        // Host widgets (components) can still be empty here and fill in later, so keep them.
        if (isEmpty(el) && !el.matches(components)) continue;
        if (el.contains(h1) && AV.text(el).length - AV.text(h1).length < 200) continue;
        const wrapper = /^(DIV|SECTION|ARTICLE|MAIN)$/.test(el.tagName) &&
          !el.matches(components) && el.querySelector(BLOCK_CHILD);
        if (wrapper || (el.contains(h1) && el !== h1)) walk(el, false);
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
    if (el.matches(componentSelector()) && !AV.text(el)) return 120;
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
    const title = AV.platform?.titleText?.(h1) || AV.headingText(h1);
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
      // A second <h1> (some sites use one per unit) opens a section, like an <h2>.
      if (tag === 'H2' || tag === 'H1') {
        section = { title: AV.headingText(el), anchor: el, cards: [] };
        sections.push(section);
        card = null;
        continue;
      }
      if (/^H[3-6]$/.test(tag)) {
        newCard(AV.headingText(el));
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
