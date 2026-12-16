/**
 * Learn Visual: URL anatomy visual (platform-agnostic).
 *
 * Splits any URL found in a code block into protocol, host, endpoint and parameters, and flags
 * parameter values that resemble common attack payloads.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  // Absolute URLs, src/href/action attribute values, and request-line style paths with a query.
  const URL_RE = /(https?:\/\/[^\s"'<>]+)|(?:src|href|action)=["']([^"']+)["']|^((?:GET|POST|PUT|DELETE)\s+)?(\/[^\s]*\?[^\s]+)/i;

  /** Signatures of common payload classes, each paired with a learner-facing explanation. */
  const PAYLOAD_HINTS = [
    [/\.\.[\/\\]|%2e%2e|%252e|\.\.%/i, 'Path traversal sequence: climbs out of the intended folder.'],
    [/%00|\\0/i, 'Null byte: can cut a path short in some file APIs.'],
    [/<\s*script|onerror=|javascript:/i, 'Script injection: may run in the victim\'s browser.'],
    [/'|--|\bunion\b|\bor\b\s+\d/i, 'SQL syntax: may change the database query.'],
    [/^\/(etc|windows|proc)\b/i, 'Absolute path to a sensitive system file.'],
  ];

  /** Returns the first URL-like string in `text`, or null. */
  function extractUrl(text) {
    const m = text.match(URL_RE);
    if (!m) return null;
    return m[1] || m[2] || m[4] || null;
  }

  /** Parses a URL into scheme, host, path and an ordered list of query parameters. */
  function parse(url) {
    const m = url.match(/^(?:(https?:)\/\/([^\/?#]+))?([^?#]*)(?:\?([^#]*))?/i);
    if (!m) return null;
    const params = (m[4] || '').split('&').filter(Boolean).map((pair) => {
      const i = pair.indexOf('=');
      return i < 0 ? { name: pair, value: '' } : { name: pair.slice(0, i), value: pair.slice(i + 1) };
    });
    return { scheme: m[1] || '', host: m[2] || '', path: m[3] || '/', params };
  }

  /** Renders the interactive breakdown; clicking a part explains its role. */
  function render(text) {
    const url = extractUrl(text);
    const u = parse(url);
    const explain = h('div', { class: 'av-ua-explain' }, 'Click any coloured part to see what it does.');

    const part = (cls, label, value, info) => {
      const el = h('button', { class: `av-ua-part ${cls}`, type: 'button' },
        h('span', { class: 'av-ua-val' }, value),
        h('span', { class: 'av-ua-label' }, label));
      el.addEventListener('click', () => {
        el.parentElement.querySelectorAll('.av-ua-part').forEach((p) => p.classList.remove('active'));
        el.classList.add('active');
        explain.replaceChildren(h('strong', {}, `${label}: `), ...[].concat(info).filter(Boolean));
      });
      return el;
    };

    const parts = [];
    if (u.scheme) parts.push(part('scheme', 'Protocol', `${u.scheme}//`, 'How the browser talks to the server. HTTPS is encrypted, but it does not make the app safe.'));
    parts.push(u.host
      ? part('host', 'Host', u.host, 'The server that receives the request.')
      : part('host', 'Host', '(same site)', 'A relative URL: the request goes to the site the page came from.'));
    parts.push(part('path', 'Endpoint', u.path, 'Which feature of the app handles the request. Here the code behind it reads parameters and acts on them.'));
    u.params.forEach((p, i) => {
      parts.push(h('span', { class: 'av-ua-sep' }, i === 0 ? '?' : '&'));
      parts.push(part('pname', 'Parameter', p.name, 'An input the server reads. Anyone can change it: it is attacker-controlled.'));
      parts.push(h('span', { class: 'av-ua-sep' }, '='));
      const hint = PAYLOAD_HINTS.find(([re]) => re.test(p.value));
      const decoded = AV.percentDecode(p.value);
      const info = [
        hint ? h('span', { class: 'av-bad' }, `⚠ ${hint[1]} `) : 'The value the server receives. Normal use sends something harmless. ',
        decoded !== p.value ? h('span', {}, ' After URL-decoding the server sees: ', h('code', {}, AV.showInvisible(decoded))) : null,
      ];
      parts.push(part(hint ? 'pval danger' : 'pval', hint ? 'Payload' : 'Value', p.value || '(empty)', info));
    });

    return h('div', { class: 'av-visual av-ua' },
      h('div', { class: 'av-visual-title' }, '🔍 Anatomy of this URL'),
      h('div', { class: 'av-ua-row' }, parts),
      explain);
  }

  AV.registerVisual({
    id: 'url-anatomy',
    priority: 10,
    test: (text) => {
      const url = extractUrl(text);
      return !!url && (/^https?:/i.test(url) || url.includes('?'));
    },
    render,
  });

  AV.urlAnatomy = { extractUrl, parse };
})();
