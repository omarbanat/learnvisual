/**
 * Learn Visual: shared utilities and extension registries.
 *
 * All content scripts share a single isolated-world global, `AV`. This file must load first:
 * it provides DOM helpers, storage, and the registries that visuals and topic modules plug into.
 */
(() => {
  const AV = (globalThis.AV = globalThis.AV || {});

  /**
   * Minimal hyperscript-style element factory.
   * Supported props: `class`, `style` (object, including custom properties), `dataset`,
   * `value`, `onX` event handlers, and plain attributes. Children may be nodes, strings
   * or arbitrarily nested arrays; null and false are skipped.
   *
   * @example h('button', { class: 'av-btn', onClick: next }, 'Next')
   */
  AV.h = function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [prop, val] of Object.entries(v)) {
          if (prop.startsWith('--')) el.style.setProperty(prop, String(val));
          else el.style[prop] = val;
        }
      }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  };

  /** Whitespace-normalised text content of an element. */
  AV.text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

  /** Promise-based delay. */
  AV.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Percent-decodes byte-wise. Unlike decodeURIComponent, it never throws on malformed input. */
  AV.percentDecode = (s) => s.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

  /** Renders control characters (currently NUL) visibly, for display only. */
  AV.showInvisible = (s) => s.replace(/\0/g, '␀');

  /** Returns the first sentence of `s`, or `s` unchanged when no sentence boundary is found. */
  AV.firstSentence = (s) => {
    const m = s.match(/^(.+?[.!?])(\s|$)/);
    return m ? m[1] : s;
  };

  /**
   * Async key-value storage backed by chrome.storage.local. Falls back to localStorage when the
   * extension context is unavailable (invalidated after an update, or in a local test harness).
   */
  AV.storage = {
    async get(key, fallback) {
      try {
        if (globalThis.chrome?.storage?.local) {
          const r = await chrome.storage.local.get(key);
          return r[key] ?? fallback;
        }
      } catch (_) { /* extension reloaded: fall through */ }
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        if (globalThis.chrome?.storage?.local) return await chrome.storage.local.set({ [key]: value });
      } catch (_) { /* fall through */ }
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* ignore */ }
    },
  };

  // ---- Visual registry -------------------------------------------------
  // A visual renders an interactive element for a matching code block.
  // Contract: { id, priority, test(codeText, ctx) => boolean, render(codeText, ctx) => Element }
  // Every matching visual is rendered, highest priority first. `ctx.nextCode` holds the text of
  // the following code block, letting a visual defer to a more specific one.
  AV.visuals = [];
  AV.registerVisual = (v) => {
    AV.visuals.push({ priority: 0, ...v });
    AV.visuals.sort((a, b) => b.priority - a.priority);
  };
  AV.visualsFor = (codeText, ctx = {}) => AV.visuals.filter((v) => {
    try { return v.test(codeText, ctx); } catch (_) { return false; }
  });

  // ---- Block enhancer registry -----------------------------------------
  // An enhancer turns a non-code block (a table, an ordered list) into an interactive version.
  // Contract: { id, priority, test(el) => boolean, render(clone, el) => Element }
  // `el` is the source node; `clone` is the player's prepared copy, which the result replaces.
  // Only the highest-priority matching enhancer runs.
  AV.enhancers = [];
  AV.registerEnhancer = (e) => {
    AV.enhancers.push({ priority: 0, ...e });
    AV.enhancers.sort((a, b) => b.priority - a.priority);
  };
  AV.enhancerFor = (el) => AV.enhancers.find((e) => {
    try { return e.test(el); } catch (_) { return false; }
  }) || null;

  // ---- Topic registry --------------------------------------------------
  // A topic module contributes subject-specific behaviour on matching pages.
  // Contract: { id, match(location) => boolean, breakBefore?(el) => boolean,
  //             cardExtras?(card, player) => Element[], extraCards?(player) => Card[] }
  // The first topic whose match() returns true is used.
  AV.topics = [];
  AV.registerTopic = (t) => AV.topics.push(t);
  AV.topicFor = (loc) => AV.topics.find((t) => t.match(loc)) || null;

  // ---- Platform registry -----------------------------------------------
  // A platform adapter tells the lesson model where a site keeps its lessons. Adapters live in
  // src/platforms/, one file per site, and are plain data unless a site needs custom logic.
  //
  // Contract (every field but id, name and hosts is optional):
  //   id, name          Identifier and display name.
  //   hosts: string[]   Hostnames the adapter serves: exact, or "*.example.com" for subdomains.
  //   path: RegExp      Further restricts the adapter to matching pathnames.
  //   container: string[]  Selectors for the lesson body, tried in order. The first one that
  //                     holds enough prose wins.
  //   title: string[]   Selectors for the lesson title. Defaults to the first <h1> in the
  //                     container, then on the page, then the document title.
  //   code: string      Extra selector for block-level code samples.
  //   skip: string      Extra selector for page chrome to leave out of cards.
  //   components: string  Extra selector for blocks to keep whole rather than descend into.
  //   callout: string   Selector for note/warning boxes, styled as callouts in the player.
  //   titleText(el): string  Turns the title element into text, for titles with icons or markup.
  //   transcript: { container?: string, cue: string }  Video transcript, used when no container
  //                     matches: its cues are grouped into paragraphs.
  //   heuristic: boolean  Fall back to finding the densest block of prose (default true). Turn it
  //                     off on video sites, where it would pick up comments or course blurbs.
  //   find(): {container, h1, kind} | null  Replaces detection entirely.
  AV.platforms = [];
  AV.registerPlatform = (p) => AV.platforms.push({ heuristic: true, ...p });
  const hostMatches = (host, name) => (host.startsWith('*.') ? name.endsWith(host.slice(1)) : name === host);
  AV.platformFor = (loc) => AV.platforms.find((p) =>
    p.hosts.some((host) => hostMatches(host, loc.hostname)) && (!p.path || p.path.test(loc.pathname))) || null;
})();
