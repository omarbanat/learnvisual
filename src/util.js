// Shared helpers. Every content script shares the `AV` namespace.
(() => {
  const AV = (globalThis.AV = globalThis.AV || {});

  /** Tiny element builder: h('div', {class: 'x', onClick: fn}, child, 'text', [more]) */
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

  AV.text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

  AV.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Percent-decode byte by byte (never throws, unlike decodeURIComponent). */
  AV.percentDecode = (s) => s.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

  /** Make invisible characters visible for display. */
  AV.showInvisible = (s) => s.replace(/\0/g, '␀');

  /** First sentence of a string. */
  AV.firstSentence = (s) => {
    const m = s.match(/^(.+?[.!?])(\s|$)/);
    return m ? m[1] : s;
  };

  /** chrome.storage.local with a localStorage fallback (for the test harness). */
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
  // A visual turns a code block into something interactive.
  // { id, priority, test(codeText, ctx) => bool, render(codeText, ctx) => Element }
  AV.visuals = [];
  AV.registerVisual = (v) => {
    AV.visuals.push({ priority: 0, ...v });
    AV.visuals.sort((a, b) => b.priority - a.priority);
  };
  AV.visualsFor = (codeText, ctx = {}) => AV.visuals.filter((v) => {
    try { return v.test(codeText, ctx); } catch (_) { return false; }
  });

  // ---- Topic registry --------------------------------------------------
  // A topic adds visuals, per-card extras and extra cards (playground, quiz) for one subject.
  // { id, match(location) => bool, cardExtras(card, player) => Element[], extraCards(player) => Card[] }
  AV.topics = [];
  AV.registerTopic = (t) => AV.topics.push(t);
  AV.topicFor = (loc) => AV.topics.find((t) => t.match(loc)) || null;
})();
