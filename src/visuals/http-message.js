/**
 * Learn Visual: HTTP message anatomy (platform-agnostic visual).
 *
 * Lays out a raw HTTP request or response line by line: start line, headers and body. Clicking a
 * line explains it, with notes on the headers that matter for security (cookies, CORS, framing,
 * request smuggling).
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;

  const REQUEST_LINE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE|CONNECT)\s+(\S+)\s+HTTP\/[\d.]+$/i;
  const STATUS_LINE = /^HTTP\/[\d.]+\s+(\d{3})(?:\s+(.*))?$/i;
  const HEADER = /^([A-Za-z0-9!#$%&'*+.^_`|~-]+):\s?(.*)$/;

  const METHODS = {
    GET: 'Asks for a resource. Should not change anything on the server.',
    POST: 'Sends data for the server to process, such as a form or a login.',
    PUT: 'Replaces a resource with the body of the request.',
    PATCH: 'Changes part of a resource.',
    DELETE: 'Deletes a resource.',
    HEAD: 'Like GET, but asks for the headers only.',
    OPTIONS: 'Asks which methods are allowed. Browsers send it as the CORS "preflight".',
    TRACE: 'Echoes the request back. Usually disabled, since it can leak headers.',
    CONNECT: 'Opens a tunnel through a proxy.',
  };

  const STATUS = {
    1: 'Informational: the server got the request and the exchange continues.',
    2: 'Success.',
    3: 'Redirect: the resource is somewhere else (see Location).',
    4: 'Client error: something about the request was wrong or not allowed.',
    5: 'Server error: the server failed. Verbose 500 pages can leak stack traces and versions.',
  };
  const STATUS_CODES = {
    200: 'OK', 201: 'Created', 204: 'No content', 301: 'Moved permanently', 302: 'Found (temporary redirect)',
    304: 'Not modified: use your cached copy', 400: 'Bad request', 401: 'Unauthorized: log in first',
    403: 'Forbidden: logged in or not, you may not see this', 404: 'Not found', 405: 'Method not allowed',
    429: 'Too many requests: rate limited', 500: 'Internal server error', 502: 'Bad gateway', 503: 'Service unavailable',
  };

  // Lower-case header name → explanation. A leading ⚠ marks notes about attacks.
  const HEADERS = {
    host: 'Which website on the server the request is for. ⚠ If the app trusts it to build links (password reset emails), a forged Host header can poison them.',
    'user-agent': 'Identifies the browser or tool. Anyone can set it to anything.',
    accept: 'The content types the client can handle.',
    'accept-language': 'The client\'s preferred languages.',
    'accept-encoding': 'Compression the client understands, such as gzip.',
    connection: 'Whether to keep the connection open for more requests.',
    cookie: 'Cookies the browser sends back automatically. Often holds the session ID: whoever has it is logged in as you.',
    'set-cookie': 'Tells the browser to store a cookie. Flags matter: HttpOnly hides it from JavaScript, Secure keeps it on HTTPS, SameSite limits cross-site sending.',
    'content-type': 'The format of the body, such as application/json or application/x-www-form-urlencoded.',
    'content-length': 'The size of the body in bytes. ⚠ If it disagrees with Transfer-Encoding, servers can split requests differently: request smuggling.',
    'transfer-encoding': 'The body is sent in chunks, each with its own length. ⚠ Combined with Content-Length, a front end and back end may disagree on where the request ends: request smuggling.',
    authorization: 'Credentials, such as "Bearer <token>" or Basic (base64 of user:password, which is encoding, not encryption).',
    origin: 'The site that made the request. Servers use it for CORS and CSRF checks.',
    referer: 'The page the request came from. It can leak URLs, including any tokens in them.',
    'x-forwarded-for': 'The client IP, as reported by a proxy. ⚠ Clients can set it themselves, so trusting it for rate limits or IP allow-lists is a bug.',
    'x-forwarded-host': 'The original Host, as reported by a proxy. ⚠ Often trusted when it should not be.',
    location: 'Where a redirect points. ⚠ If built from user input, it can become an open redirect.',
    'cache-control': 'Who may cache the response, and for how long. ⚠ Caching private pages can leak them to other users.',
    'access-control-allow-origin': 'CORS: which other sites may read this response. ⚠ Reflecting any Origin here, together with credentials, lets any site read your data.',
    'access-control-allow-credentials': 'CORS: whether cookies are included in cross-site reads.',
    'content-security-policy': 'Limits where scripts, styles and frames may load from. A strong policy blunts XSS.',
    'x-frame-options': 'Whether other sites may put this page in a frame. Prevents clickjacking.',
    'strict-transport-security': 'Tells the browser to use HTTPS only for this site, for a set time.',
    'x-content-type-options': '"nosniff" stops the browser guessing a different content type than the one declared.',
    server: 'The server software, sometimes with its version: useful to attackers looking for known bugs.',
    'x-powered-by': 'The framework behind the site. Leaks information for no benefit.',
    'upgrade-insecure-requests': 'The browser prefers HTTPS versions of links.',
    'sec-fetch-site': 'Set by the browser: whether the request is same-origin, same-site or cross-site. Pages cannot forge it.',
    'x-csrf-token': 'An anti-CSRF token: a value another site cannot know, so it cannot forge this request.',
  };

  /** Splits a raw message into { kind, start, headers: [[name, value]], body } or null. */
  function parse(text) {
    const lines = text.replace(/\r/g, '').split('\n');
    const first = lines[0].trim();
    const req = first.match(REQUEST_LINE);
    const res = !req && first.match(STATUS_LINE);
    if (!req && !res) return null;
    const headers = [];
    let i = 1;
    for (; i < lines.length && lines[i].trim(); i++) {
      const m = lines[i].match(HEADER);
      if (!m) return null;
      headers.push([m[1], m[2]]);
    }
    const body = lines.slice(i + 1).join('\n').trim();
    return req
      ? { kind: 'request', method: req[1].toUpperCase(), target: req[2], start: first, headers, body }
      : { kind: 'response', code: +res[1], reason: res[2] || '', start: first, headers, body };
  }

  function bodyInfo(msg) {
    const type = (msg.headers.find(([n]) => n.toLowerCase() === 'content-type')?.[1] || '').toLowerCase();
    const parts = ['The payload of the message.'];
    if (/x-www-form-urlencoded/.test(type) || /^[\w%.-]+=[^&\s]*(&[\w%.-]+=[^&\s]*)*$/.test(msg.body)) {
      const fields = msg.body.split('&').map((p) => p.split('=')[0]).filter(Boolean);
      parts.push(` Form fields: ${fields.join(', ')}. Each one is attacker-controlled input.`);
    } else if (/json/.test(type) || /^[{[]/.test(msg.body)) {
      parts.push(' JSON data. Every value in it is attacker-controlled input.');
    }
    return parts;
  }

  function render(text) {
    const msg = parse(text);
    const explain = h('div', { class: 'av-ua-explain' }, 'Click any line to see what it does.');
    const lines = [];

    const line = (cls, content, info) => {
      const el = h('button', { class: `av-http-line ${cls}`, type: 'button' }, content);
      el.addEventListener('click', () => {
        lines.forEach((l) => l.classList.toggle('active', l === el));
        explain.replaceChildren(...[].concat(info).map((x) => (typeof x === 'string' && x.startsWith('⚠') ? h('span', { class: 'av-bad' }, x) : x)));
      });
      lines.push(el);
      return el;
    };

    if (msg.kind === 'request') {
      const query = msg.target.includes('?') && AV.urlAnatomy?.parse(msg.target);
      line('start', [h('span', { class: 'av-http-method' }, msg.method), ' ', h('span', { class: 'av-http-target' }, msg.target), ' ', h('span', { class: 'av-muted' }, msg.start.split(/\s+/).pop())], [
        h('strong', {}, 'Request line: '),
        `${msg.method}: ${METHODS[msg.method] || ''} `,
        `The path ${msg.target.split('?')[0]} picks the feature that handles it.`,
        query?.params.length ? ` Query parameters (${query.params.map((p) => p.name).join(', ')}) are input the server reads.` : '',
      ]);
    } else {
      const cls = Math.floor(msg.code / 100);
      line(`start s${cls}`, [h('span', { class: 'av-muted' }, msg.start.split(/\s+/)[0]), ' ', h('span', { class: 'av-http-code' }, msg.code), ' ', msg.reason], [
        h('strong', {}, `Status ${msg.code}: `),
        STATUS_CODES[msg.code] ? `${STATUS_CODES[msg.code]}. ` : '',
        STATUS[cls] || '',
      ]);
    }

    for (const [name, value] of msg.headers) {
      const known = HEADERS[name.toLowerCase()];
      const [note, warn] = (known || '').split(' ⚠ ');
      line(`hdr${warn ? ' warn' : ''}`, [h('span', { class: 'av-http-name' }, name), h('span', { class: 'av-muted' }, ': '), h('span', { class: 'av-http-val' }, value)], [
        h('strong', {}, `${name}: `),
        known ? note : name.toLowerCase().startsWith('x-') ? 'A custom header. Apps often trust these more than they should.' : 'An HTTP header: extra information about the message.',
        warn ? ' ' : '',
        warn ? `⚠ ${warn}` : '',
      ]);
    }
    if (msg.body) line('body', msg.body.length > 400 ? `${msg.body.slice(0, 400)}…` : msg.body, [h('strong', {}, 'Body: '), ...bodyInfo(msg)]);

    const counts = `${msg.headers.length} header${msg.headers.length === 1 ? '' : 's'}${msg.body ? ' and a body' : ''}`;
    return h('div', { class: 'av-visual av-http' },
      h('div', { class: 'av-visual-title' }, msg.kind === 'request' ? `📨 Anatomy of this request (${counts})` : `📬 Anatomy of this response (${counts})`),
      h('div', { class: 'av-http-msg' }, lines),
      explain);
  }

  AV.registerVisual({
    id: 'http-message',
    priority: 20,
    // A bare request line is better served by the URL anatomy; need at least one header.
    test: (text) => !!parse(text)?.headers.length,
    render,
  });

  AV.httpMessage = { parse };
})();
