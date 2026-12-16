/**
 * Learn Visual: lesson player.
 *
 * Full-screen overlay, isolated in a shadow root, that presents a lesson one card at a time with
 * section progress, keyboard navigation, skim mode and persisted progress. Cards are built lazily
 * and cached, so interactive state (animations, simulators, quizzes) survives navigation.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  /** Section label used to group cards in the progress bar. */
  const segTitleOf = (c) => c.section?.title || c.sectionTitle || 'Lesson';

  /**
   * Skim-mode support: moves everything after a long paragraph's first sentence into a
   * collapsible span. Visibility is driven purely by CSS, so toggling skim mode needs no
   * re-render. Only direct text-node children are split, which keeps inline markup intact.
   */
  function skimify(p) {
    if (AV.text(p).length < 170) return;
    let before = 0;
    for (const node of [...p.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE) {
        const m = /[.!?](?=\s+[A-Z(])/.exec(node.data);
        if (m && before + m.index > 25) {
          const after = node.splitText(m.index + 1);
          const restLen = AV.text(p).length - (before + m.index + 1);
          if (restLen < 50) { p.normalize(); return; }
          const rest = h('span', { class: 'av-rest' });
          let n = after;
          while (n) { const nx = n.nextSibling; rest.append(n); n = nx; }
          p.append(h('button', {
            class: 'av-more', type: 'button',
            onClick: () => p.classList.add('open'),
          }, 'more'), rest);
          p.classList.add('av-skimmable');
          return;
        }
      }
      before += (node.textContent || '').length;
    }
  }

  /** Lesson player bound to a single lesson model and an optional topic module. */
  class Player {
    constructor(lesson, topic) {
      this.lesson = lesson;
      this.topic = topic;
      this.cards = [...lesson.cards];
      if (topic?.extraCards) this.cards.push(...topic.extraCards(this));
      const terms = AV.keyTermsCard?.(lesson);
      if (terms) this.cards.push(terms);
      this.cards.push({ kind: 'recap', sectionTitle: 'Recap' });

      this.segs = [];
      this.cards.forEach((c, i) => {
        const title = segTitleOf(c);
        if (this.segs.at(-1)?.title !== title) this.segs.push({ title, start: i, count: 0 });
        this.segs.at(-1).count += 1;
        c.segIndex = this.segs.length - 1;
      });

      this.cache = new Map();
      this.index = 0;
      this.max = 0;
      this.done = false;
      this.skim = true;
      this.isOpen = false;
      // Academy keys predate multi-platform support and stay path-only so saved progress survives.
      const site = location.hostname === 'portswigger.net' ? '' : location.hostname;
      this.storeKey = `av:progress:${site}${location.pathname}`;
      this.onKey = this.onKey.bind(this);
    }

    /** Restores saved progress, then renders the launcher and overlay into a shadow root. */
    async mount() {
      const saved = await AV.storage.get(this.storeKey, null);
      if (saved) {
        this.index = Math.min(saved.index || 0, this.cards.length - 1);
        this.max = Math.min(saved.max || 0, this.cards.length - 1);
        this.done = !!saved.done;
      }
      this.skim = await AV.storage.get('av:skim', true);

      this.host = h('div', { id: 'learnvisual-host' });
      this.root = this.host.attachShadow({ mode: 'open' });
      const css = h('link', { rel: 'stylesheet', href: AV.cssUrl });
      const ready = new Promise((r) => { css.onload = r; css.onerror = r; });

      this.launcher = h('button', { class: 'av-launch', type: 'button', onClick: () => this.open() });
      this.paintLauncher();

      this.segbar = h('div', { class: 'av-segbar' }, this.segs.map((s, i) => h('button', {
        class: 'av-seg-btn', type: 'button', title: s.title, style: { flexGrow: s.count },
        onClick: () => this.go(this.segs[i].start),
      }, h('span', { class: 'av-seg-fill' }), h('span', { class: 'av-seg-label' }, s.title))));

      this.skimBtn = h('button', {
        class: 'av-btn ghost small', type: 'button', title: 'Skim mode (S): show only the first sentence of each paragraph',
        onClick: () => this.toggleSkim(),
      });
      this.counter = h('span', { class: 'av-counter' });
      this.stage = h('main', { class: 'av-stage' });
      this.prevBtn = h('button', { class: 'av-btn', type: 'button', onClick: () => this.go(this.index - 1) }, '← Back');
      this.nextBtn = h('button', { class: 'av-btn primary', type: 'button', onClick: () => this.go(this.index + 1) });

      this.overlay = h('div', { class: 'av-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Interactive lesson' },
        h('header', { class: 'av-top' },
          h('div', { class: 'av-top-row' },
            h('div', { class: 'av-brand' },
              h('img', { class: 'av-logo', src: AV.logoSmallUrl || AV.logoUrl, alt: '' }),
              h('span', { class: 'av-brand-name' }, 'Learn Visual'),
              h('span', { class: 'av-brand-sep' }, '/'),
              h('span', { class: 'av-brand-title' }, this.lesson.title)),
            h('div', { class: 'av-top-actions' },
              this.skimBtn,
              h('button', { class: 'av-btn ghost small', type: 'button', title: 'Back to the normal page (Esc)', onClick: () => this.close() }, '✕ Close'))),
          this.segbar),
        this.stage,
        h('footer', { class: 'av-bottom' },
          this.prevBtn,
          h('div', { class: 'av-bottom-mid' }, this.counter, h('span', { class: 'av-keys' }, '← → to move · S skim · Esc close')),
          this.nextBtn));

      this.root.append(css, this.launcher, this.overlay);
      document.documentElement.append(this.host);
      await ready;
      this.host.classList.add('ready');
      this.applySkim();
    }

    /** Updates the floating launcher label: start, resume, or completed. */
    paintLauncher() {
      const resume = this.max > 0 && !this.done;
      this.launcher.replaceChildren(
        h('span', { class: 'av-launch-icon' }, h('img', { src: AV.logoUrl, alt: '' }), this.done ? h('span', { class: 'av-launch-done' }, '✓') : null),
        h('span', { class: 'av-launch-text' },
          h('strong', {}, resume ? 'Resume interactive lesson' : 'Interactive lesson'),
          h('small', {}, resume ? `Card ${this.index + 1} of ${this.cards.length}` : `${this.cards.length} short cards with visuals`)));
    }

    /** Toggles the overlay. Invoked by the toolbar action. */
    toggle() { this.isOpen ? this.close() : this.open(); }

    /** Closes the overlay and removes the player from the page. */
    destroy() {
      if (this.isOpen) this.close();
      this.host?.remove();
    }

    /** Opens the overlay at card `i` (defaults to the saved position) and locks page scrolling. */
    open(i) {
      this.isOpen = true;
      this.overlay.classList.add('show');
      this.launcher.classList.add('hide');
      this.prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.addEventListener('keydown', this.onKey, true);
      this.go(typeof i === 'number' ? i : this.index, true);
    }

    /** Closes the overlay, restores page scrolling and refreshes the launcher's resume state. */
    close() {
      this.isOpen = false;
      this.overlay.classList.remove('show');
      this.launcher.classList.remove('hide');
      document.documentElement.style.overflow = this.prevOverflow || '';
      document.removeEventListener('keydown', this.onKey, true);
      this.paintLauncher();
    }

    /** Keyboard shortcuts. Ignored while the user is typing in a field inside the player. */
    onKey(e) {
      const target = e.composedPath()[0];
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'ArrowRight') { this.go(this.index + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { this.go(this.index - 1); e.preventDefault(); }
      else if (e.key === 'Escape') { this.close(); e.preventDefault(); }
      else if (e.key === 's' || e.key === 'S') { this.toggleSkim(); e.preventDefault(); }
      else return;
      e.stopPropagation();
    }

    /** Flips skim mode and persists the preference. */
    toggleSkim() {
      this.skim = !this.skim;
      AV.storage.set('av:skim', this.skim);
      this.applySkim();
    }

    applySkim() {
      this.overlay.classList.toggle('skim', this.skim);
      this.skimBtn.textContent = this.skim ? '⚡ Skim: on' : '📖 Skim: off';
      this.skimBtn.classList.toggle('on', this.skim);
    }

    /** Navigates to card `i`, animating in the direction of travel, and persists progress. */
    go(i, instant) {
      if (i < 0 || i >= this.cards.length) return;
      const dir = i >= this.index ? 'fwd' : 'back';
      this.index = i;
      this.max = Math.max(this.max, i);
      if (i === this.cards.length - 1) this.done = true;

      const el = this.cardEl(i);
      el.classList.remove('enter-fwd', 'enter-back');
      if (!instant) { void el.offsetWidth; el.classList.add(`enter-${dir}`); }
      this.stage.replaceChildren(el);
      this.stage.scrollTop = 0;

      this.paintChrome();
      AV.storage.set(this.storeKey, { index: this.index, max: this.max, done: this.done });
    }

    /** Syncs the progress bar, counter and footer buttons with the current position. */
    paintChrome() {
      const i = this.index;
      const cur = this.cards[i].segIndex;
      [...this.segbar.children].forEach((btn, si) => {
        const s = this.segs[si];
        const pct = si < cur ? 100 : si > cur ? 0 : ((i - s.start + 1) / s.count) * 100;
        btn.querySelector('.av-seg-fill').style.width = `${pct}%`;
        btn.classList.toggle('current', si === cur);
        btn.classList.toggle('seen', s.start <= this.max);
      });
      this.counter.textContent = `${i + 1} / ${this.cards.length}`;
      this.prevBtn.disabled = i === 0;
      const last = i === this.cards.length - 1;
      this.nextBtn.textContent = last ? '✓ Finish' : 'Next →';
      this.nextBtn.onclick = last ? () => this.close() : null;
    }

    /** Returns the element for card `i`, building and caching it on first access. */
    cardEl(i) {
      if (!this.cache.has(i)) this.cache.set(i, this.buildCard(this.cards[i], i));
      return this.cache.get(i);
    }

    /** Renders card chrome (kicker and headings) around the kind-specific body. */
    buildCard(card, i) {
      const seg = this.segs[card.segIndex];
      const head = [];
      if (card.kind === 'content' && card.isSectionStart) {
        head.push(h('div', { class: 'av-kicker' }, `Part ${card.segIndex + 1} of ${this.segs.length}`));
        head.push(h('h2', { class: 'av-h2' }, seg.title));
      } else {
        head.push(h('div', { class: 'av-kicker' }, seg.title));
      }
      if (card.subtitle) head.push(h('h3', { class: 'av-h3' }, card.subtitle));

      let body;
      if (card.kind === 'content') body = this.buildContent(card);
      else if (card.kind === 'custom') body = h('div', { class: 'av-body' }, card.intro ? h('p', { class: 'av-intro' }, card.intro) : null, card.render(this));
      else body = this.buildRecap();

      return h('article', { class: `av-card kind-${card.kind}`, dataset: { index: i } }, head, body);
    }

    buildContent(card) {
      const body = h('div', { class: 'av-body' });
      for (const node of card.nodes) body.append(...this.transform(node, card));
      const extras = this.topic?.cardExtras?.(card, this) || [];
      body.append(...extras);
      return body;
    }

    /**
     * Converts one source node into player-ready elements: code blocks gain a copy action and
     * any matching visuals, embeds become click-to-load, lab widgets become links, and prose is
     * cloned (with IDs stripped to avoid collisions) and made skimmable.
     */
    transform(node, card) {
      if (AV.isCodeBlock(node)) {
        const raw = node.textContent.replace(/^\s*\n/, '').replace(/\s+$/, '');
        const text = raw.trim();
        const ctx = { nextCode: card.nextCode?.get(node) };
        const copyBtn = h('button', {
          class: 'av-copy', type: 'button', title: 'Copy',
          onClick: () => {
            navigator.clipboard?.writeText(text).then(() => {
              copyBtn.textContent = '✓ copied';
              setTimeout(() => { copyBtn.textContent = 'copy'; }, 1200);
            });
          },
        }, 'copy');
        const out = [h('div', { class: 'av-code' }, h('pre', {}, raw), copyBtn)];
        for (const v of AV.visualsFor(text, ctx)) {
          try { out.push(v.render(text, ctx)); } catch (err) { console.warn('[Learn Visual] visual failed', v.id, err); }
        }
        return out;
      }

      if (node.matches('.youtube-wrapper') || node.tagName === 'IFRAME') {
        const frame = node.tagName === 'IFRAME' ? node : node.querySelector('iframe');
        if (!frame) return [];
        const slot = h('div', { class: 'av-video' });
        slot.append(h('button', {
          class: 'av-btn', type: 'button',
          onClick: () => {
            const f = frame.cloneNode(true);
            f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
            slot.replaceChildren(f);
          },
        }, '🎬 Watch the video version (optional)'));
        return [slot];
      }

      if (node.matches('[widget-id]')) {
        const link = node.querySelector('a[href]');
        if (!link) return [];
        const label = AV.text(node).replace(/\s*(access the lab|lab)\s*$/i, '').slice(0, 140) || 'Open the lab';
        return [h('a', { class: 'av-lab', href: link.href, target: '_blank', rel: 'noopener' },
          h('span', { class: 'av-lab-icon' }, '🧪'),
          h('span', {}, h('strong', {}, 'Practice lab'), h('br'), h('span', { class: 'av-muted' }, label)))];
      }

      const clone = node.cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll?.('[id]').forEach((n) => n.removeAttribute('id'));
      clone.querySelectorAll?.('a[href]').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
      if (clone.matches(AV.platform?.callout || '.highlightedarea')) clone.classList.add('av-callout');
      if (clone.tagName === 'IMG') clone.classList.add('av-img');
      if (clone.tagName === 'P') skimify(clone);
      const enhancer = AV.enhancerFor(node);
      if (enhancer) {
        try { return [enhancer.render(clone, node)]; } catch (err) { console.warn('[Learn Visual] enhancer failed', enhancer.id, err); }
      }
      return [clone];
    }

    /** Final card: a one-line summary per section, with links back into the lesson. */
    buildRecap() {
      const rows = this.lesson.sections.map((s, si) => {
        const firstP = s.cards.flatMap((c) => c.nodes).find((n) => n.tagName === 'P');
        const startIdx = this.cards.indexOf(s.cards[0]);
        return h('div', { class: 'av-recap-row' },
          h('div', { class: 'av-recap-num' }, si + 1),
          h('div', {},
            h('div', { class: 'av-recap-title' }, s.title),
            firstP ? h('div', { class: 'av-recap-sum' }, AV.firstSentence(AV.text(firstP))) : null),
          h('button', { class: 'av-btn ghost small', type: 'button', onClick: () => this.go(startIdx) }, 'Review'));
      });
      // On learning paths, hand off to the host page's own "Continue" control.
      const next = document.querySelector('#nextLink, .learning-path-content-main-bottom a.button-orange');
      const upNext = next && AV.text(next).replace(/^continue\s*/i, '');
      const cont = next ? h('div', { class: 'av-row-btns' }, h('button', {
        class: 'av-btn primary', type: 'button',
        onClick: () => { this.close(); next.click(); },
      }, 'Continue to the next page →'), upNext ? h('span', { class: 'av-muted', style: { alignSelf: 'center' } }, upNext) : null) : null;

      return h('div', { class: 'av-body' },
        h('h2', { class: 'av-h2' }, '🏁 Nice work!'),
        h('p', { class: 'av-intro' }, 'Here is the whole lesson in a few lines. Click Review to jump back to any part.'),
        h('div', { class: 'av-recap' }, rows),
        cont);
    }
  }

  AV.Player = Player;
})();
