/**
 * Learn Visual: topic module, path traversal.
 *
 * Contributes topic-specific visuals and practice: a request-flow diagram, an /etc/passwd field
 * explainer, a defense-pipeline simulator (inline beside each documented obstacle, and as a full
 * playground) and a quiz. The simulator models the server-side processing order described in the
 * lesson, so each documented bypass succeeds against its own defense and fails against
 * canonical-path validation.
 */
(() => {
  const AV = globalThis.AV;
  const { h } = AV;
  const T = AV.traversal;
  const BASE = T.BASE;

  // ---------------------------------------------------------------------------
  // Request-flow diagram
  // Step-through animation of one request, in normal and attack mode.
  // ---------------------------------------------------------------------------
  function FlowDiagram() {
    let mode = 'normal';
    let i = -1;
    let timer = null;

    const value = () => (mode === 'normal' ? '218.png' : '../../../etc/passwd');
    const steps = () => {
      const v = value();
      const full = `${BASE}/${v}`;
      const resolved = T.resolve(full);
      const read = T.readFile(T.splitAbs(resolved));
      return [
        { node: 'browser', lane: null, title: 'The browser asks for a file', code: `GET /loadImage?filename=${v}` },
        { node: 'app', lane: 'l1', dir: 'go', title: 'The app receives filename and trusts it', code: `filename = "${v}"` },
        { node: 'app', lane: null, title: 'The app glues the base folder onto your input', code: `"${BASE}/" + "${v}"\n= ${full}` },
        { node: 'fs', lane: 'l2', dir: 'go', title: 'The operating system resolves the path', code: full === resolved ? full : `${full}\n→ ${resolved}` },
        { node: 'browser', lane: 'both', dir: 'back', title: mode === 'normal' ? 'The product image comes back 🙂' : 'The password file comes back 😱', code: read.body, result: true },
      ];
    };

    const nodes = {
      browser: h('div', { class: 'av-flow-node' }, h('div', { class: 'av-flow-emoji' }, '🧑‍💻'), 'Browser'),
      app: h('div', { class: 'av-flow-node' }, h('div', { class: 'av-flow-emoji' }, '⚙️'), 'Web app'),
      fs: h('div', { class: 'av-flow-node' }, h('div', { class: 'av-flow-emoji' }, '🗄️'), 'Filesystem'),
    };
    const lanes = { l1: h('div', { class: 'av-flow-lane' }, h('i')), l2: h('div', { class: 'av-flow-lane' }, h('i')) };
    const msg = h('div', { class: 'av-flow-msg' });
    const dots = h('div', { class: 'av-flow-dots' });

    const modeBtns = ['normal', 'attack'].map((m) => h('button', {
      class: `av-seg${m === mode ? ' on' : ''}`, type: 'button',
      onClick: () => {
        mode = m;
        modeBtns.forEach((b, j) => b.classList.toggle('on', ['normal', 'attack'][j] === m));
        el.classList.toggle('attack', m === 'attack');
        reset();
        play();
      },
    }, m === 'normal' ? '😇 Normal request' : '😈 Attack request'));

    function render() {
      const all = steps();
      Object.values(nodes).forEach((n) => n.classList.remove('on'));
      Object.values(lanes).forEach((l) => { l.className = 'av-flow-lane'; });
      dots.replaceChildren(...all.map((_, j) => h('span', { class: j <= i ? 'on' : '' })));
      if (i < 0) {
        msg.replaceChildren(h('div', { class: 'av-flow-title' }, 'Press ▶ Play, or switch between a normal and an attack request.'));
        return;
      }
      const s = all[i];
      nodes[s.node].classList.add('on');
      const laneList = s.lane === 'both' ? ['l1', 'l2'] : s.lane ? [s.lane] : [];
      laneList.forEach((l) => {
        void lanes[l].offsetWidth; // force a reflow so the CSS animation restarts
        lanes[l].classList.add('on', s.dir);
      });
      msg.replaceChildren(
        h('div', { class: 'av-flow-title' }, `${i + 1}. ${s.title}`),
        h('pre', { class: `av-file${s.result && mode === 'attack' ? ' bad' : ''}` }, s.code));
    }

    function reset() { clearInterval(timer); timer = null; i = -1; render(); }
    function next() { if (i >= steps().length - 1) i = -1; i += 1; render(); }
    function play() {
      reset();
      next();
      timer = setInterval(() => {
        if (i >= steps().length - 1) { clearInterval(timer); timer = null; return; }
        next();
      }, 1500);
    }

    const el = h('div', { class: 'av-visual av-flow' },
      h('div', { class: 'av-visual-title' }, '🎬 What happens behind this URL'),
      h('div', { class: 'av-segs' }, modeBtns),
      h('div', { class: 'av-flow-stage' }, nodes.browser, lanes.l1, nodes.app, lanes.l2, nodes.fs),
      dots, msg,
      h('div', { class: 'av-row-btns' },
        h('button', { class: 'av-btn primary', type: 'button', onClick: play }, '▶ Play'),
        h('button', { class: 'av-btn', type: 'button', onClick: () => { clearInterval(timer); timer = null; next(); } }, 'Step ⏭')));
    render();
    return el;
  }

  AV.registerVisual({
    id: 'pt-flow',
    priority: 30,
    test: (text) => /^\/var\/www\/images\/[\w.-]+$/.test(text.trim()),
    render: () => FlowDiagram(),
  });

  // ---------------------------------------------------------------------------
  // /etc/passwd explainer
  // Field-by-field breakdown of the file that most traversal demonstrations target.
  // ---------------------------------------------------------------------------
  const PASSWD_FIELDS = [
    ['Username', 'The account name. Attackers use these to guess logins or target accounts.'],
    ['Password', '"x" means the real hash lives in /etc/shadow, which the web server usually cannot read.'],
    ['User ID', '0 is root, the all-powerful admin.'],
    ['Group ID', 'The user\'s main group.'],
    ['Comment', 'Usually the full name. Often empty.'],
    ['Home folder', 'Where the user\'s files live. Next target, e.g. /home/carlos/...'],
    ['Shell', '/bin/bash means a real login. nologin means a service account.'],
  ];

  function PasswdExplainer() {
    const info = h('div', { class: 'av-ua-explain' }, 'Why do attackers love this file? Click any field.');
    const lines = T.PASSWD.split('\n').map((line) => h('div', { class: 'av-pw-line' },
      line.split(':').flatMap((f, i) => [
        i ? h('span', { class: 'av-pw-colon' }, ':') : null,
        h('button', {
          class: `av-pw-f f${i}`, type: 'button', title: PASSWD_FIELDS[i][0],
          onClick: () => info.replaceChildren(h('strong', {}, `${PASSWD_FIELDS[i][0]}: `), PASSWD_FIELDS[i][1]),
        }, f || '∅'),
      ])));
    return h('div', { class: 'av-visual' },
      h('div', { class: 'av-visual-title' }, '📄 Inside /etc/passwd'),
      h('div', { class: 'av-pw' }, lines),
      h('div', { class: 'av-pw-legend' }, PASSWD_FIELDS.map(([name], i) => h('span', { class: `av-pw-key f${i}` }, name))),
      info);
  }

  AV.registerVisual({
    id: 'pt-passwd',
    priority: 30,
    test: (text) => text.trim() === '/etc/passwd',
    render: () => PasswdExplainer(),
  });

  // ---------------------------------------------------------------------------
  // Defense-pipeline simulator
  // Each scenario mirrors one defense from the lesson. Config flags:
  //   block        reject input containing ../ or ..\
  //   strip        remove ../ sequences in a single, non-recursive pass
  //   doubleDecode URL-decode a second time after filtering
  //   prefix       require the input to start with the base directory
  //   suffix       require the input to end with .png
  //   absolute     an absolute input replaces the base directory (path-join semantics)
  //   canonical    resolve the full path, then require it to remain inside the base directory
  // ---------------------------------------------------------------------------
  const SCENARIOS = [
    {
      id: 'simple', name: 'No defenses', cfg: {},
      story: 'The app sticks your input onto /var/www/images/ and opens the result.',
      hint: 'Climb out with ../ three times, then walk into etc.',
      solution: '../../../etc/passwd',
    },
    {
      id: 'absolute', name: '../ blocked', cfg: { block: true, absolute: true },
      story: 'The app rejects any input containing ../. Its file API, though, ignores the base folder when the input starts with "/".',
      hint: 'You don\'t need ../ at all if you start from the root.',
      solution: '/etc/passwd',
    },
    {
      id: 'nested', name: '../ stripped once', cfg: { strip: true },
      story: 'The app deletes every ../ it finds, but only in one pass.',
      hint: 'Hide a ../ inside another: deleting the inner one leaves a new one behind. Try ....//',
      solution: '....//....//....//etc/passwd',
    },
    {
      id: 'encoded', name: 'Blocked, then decoded again', cfg: { block: true, doubleDecode: true },
      story: 'The framework URL-decodes your input once, the app blocks ../, and then it URL-decodes it a second time.',
      hint: 'Encode the slash twice: / → %2f → %252f. The block sees %2f, the second decode makes it a slash.',
      solution: '..%252f..%252f..%252fetc/passwd',
    },
    {
      id: 'prefix', name: 'Must start with the base folder', cfg: { prefix: true, absolute: true },
      story: 'The app checks that the filename starts with /var/www/images.',
      hint: 'Start with the folder it expects, then climb out of it.',
      solution: '/var/www/images/../../../etc/passwd',
    },
    {
      id: 'suffix', name: 'Must end with .png', cfg: { suffix: true },
      story: 'The app checks that the filename ends with .png. The file API underneath is C code that stops reading at a null byte (%00).',
      hint: 'Finish the real path, add %00, then add .png to keep the check happy.',
      solution: '../../../etc/passwd%00.png',
    },
    {
      id: 'secure', name: '✅ Secure version', cfg: { canonical: true },
      story: 'The app resolves the full path first (canonicalizes it), then checks it is still inside /var/www/images/. This is the recommended defense.',
      hint: 'Throw every trick from the other scenarios at it. None should work, and that is the point.',
      solution: null,
    },
  ];
  const byId = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));

  /**
   * Simulates server-side handling of a raw `filename` value under a scenario's defenses.
   * Stage order follows the lesson: decode, block/strip, second decode, prefix and suffix
   * checks, path construction, null-byte truncation, normalisation, canonical-path check.
   *
   * @returns {{stages: Array<{name, note, value, status}>, resolved?: string, path?: string,
   *            response: {status: number, body: string}}}
   */
  function runPipeline(raw, cfg) {
    const stages = [];
    const add = (name, note, value, status = 'ok') => stages.push({ name, note, value, status });
    const blocked = (name, note, value) => {
      add(name, note, value, 'blocked');
      return { stages, response: { status: 400, body: `400 Bad Request: ${note}` } };
    };
    const TRAV = /\.\.[\/\\]/;

    let v = raw;
    add('Your input', 'Exactly what you typed after filename=', v, 'input');
    const d1 = AV.percentDecode(v);
    add('URL-decode', 'The web framework turns %XX codes into characters, once', d1, d1 !== v ? 'changed' : 'ok');
    v = d1;

    if (cfg.block) {
      if (TRAV.test(v)) return blocked('Block ../', 'Input contains a traversal sequence', v);
      add('Block ../', 'No ../ found, so the input is allowed through', v, 'pass');
    }
    if (cfg.strip) {
      const s = v.replace(/\.\.[\/\\]/g, '');
      add('Strip ../', 'Deletes every ../ in a single pass', s, s !== v ? 'changed' : 'ok');
      v = s;
    }
    if (cfg.doubleDecode) {
      const d2 = AV.percentDecode(v);
      add('URL-decode again', 'A second, unnecessary decode', d2, d2 !== v ? 'changed' : 'ok');
      v = d2;
    }
    if (cfg.prefix) {
      if (!v.startsWith(BASE)) return blocked('Starts with base?', `Must start with ${BASE}`, v);
      add('Starts with base?', `Begins with ${BASE}, OK`, v, 'pass');
    }
    if (cfg.suffix) {
      if (!v.endsWith('.png')) return blocked('Ends with .png?', 'Must end with .png', v);
      add('Ends with .png?', 'Ends with .png, OK', v, 'pass');
    }

    let path = cfg.absolute && /^[\/\\]/.test(v) ? v : `${BASE}/${v}`;
    add('Build path', cfg.absolute && /^[\/\\]/.test(v)
      ? 'Your input starts with "/", so the file API ignores the base folder'
      : 'Base folder + your input', path);

    const nul = path.indexOf('\0');
    if (nul >= 0) {
      path = path.slice(0, nul);
      add('Null byte', 'The C file API stops reading at ␀, so everything after it disappears', path, 'changed');
    }

    const resolved = T.resolve(path);
    add('Resolve path', 'The OS works out where the ../ and ./ really lead', resolved, resolved !== path ? 'changed' : 'ok');

    if (cfg.canonical) {
      if (!(resolved + '/').startsWith(BASE + '/')) {
        return blocked('Inside base?', `Resolved path ${resolved} is outside ${BASE}/`, resolved);
      }
      add('Inside base?', 'Resolved path is still inside the images folder', resolved, 'pass');
    }

    const read = T.readFile(T.splitAbs(resolved));
    add('Read file', read.status === 200 ? 'File opened' : read.body, resolved, read.status === 200 ? 'pass' : 'blocked');
    return { stages, resolved, path, response: read };
  }

  // chrome.storage key holding the scenarios the learner has solved.
  const solvedKey = 'av:pt:solved';

  /**
   * Simulator UI. With a single scenario it renders compactly for inline use within a card;
   * with several it adds a scenario picker and tracks solved state across sessions.
   *
   * @param {{scenarios: string[], examples?: string[], title?: string}} opts
   *        `examples` are payloads lifted from the lesson text, offered as one-click inputs.
   */
  function Playground(opts) {
    let scenario = byId[opts.scenarios[0]];
    const single = opts.scenarios.length === 1;
    let solved = {};

    const story = h('div', { class: 'av-pg-story' });
    const input = h('input', { class: 'av-input av-mono', spellcheck: 'false', placeholder: '../../../etc/passwd', 'aria-label': 'filename value' });
    const pipe = h('div', { class: 'av-pg-pipe' });
    const resp = h('div', { class: 'av-pg-resp' });
    const hintBox = h('div', { class: 'av-pg-hint' });
    const treeHost = h('div');

    const pills = opts.scenarios.map((id) => h('button', {
      class: 'av-pill-btn', type: 'button', dataset: { id },
      onClick: () => select(id),
    }, byId[id].name));

    const send = () => {
      const raw = input.value;
      if (!raw) { input.focus(); return; }
      const out = runPipeline(raw, scenario.cfg);
      pipe.replaceChildren(...out.stages.map((s, i) => h('div', {
        class: `av-pg-stage ${s.status}`, style: { animationDelay: `${i * 110}ms` },
      },
      h('div', { class: 'av-pg-stage-name' }, s.name),
      h('code', { class: 'av-pg-stage-val' }, AV.showInvisible(s.value) || '(empty)'),
      h('div', { class: 'av-pg-stage-note' }, s.note))));

      const r = out.response;
      const win = r.status === 200 && out.resolved === '/etc/passwd';
      const escaped = r.status === 200 && !(out.resolved + '/').startsWith(BASE + '/');
      resp.className = `av-pg-resp show ${win ? 'win' : r.status === 200 ? 'ok' : 'fail'}`;
      resp.replaceChildren(
        h('div', { class: 'av-pg-resp-head' },
          h('code', {}, `HTTP/1.1 ${r.status} ${{ 200: 'OK', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' }[r.status]}`),
          win ? h('span', { class: 'av-pill bad' }, '🎉 You read /etc/passwd!')
            : escaped ? h('span', { class: 'av-pill bad' }, 'You escaped the folder. Now aim for /etc/passwd')
              : null),
        h('pre', { class: `av-file${win ? ' bad' : ''}` }, r.body));

      treeHost.replaceChildren();
      if (out.path) {
        treeHost.append(h('button', {
          class: 'av-btn ghost small', type: 'button',
          onClick: (e) => {
            e.target.remove();
            const anim = T.TraversalAnimator({ start: [], rel: out.path, editable: false, title: '🧭 How the OS resolves the built path' });
            treeHost.append(anim);
            anim.av.play();
          },
        }, '🧭 Show it on the folder tree'));
      }

      if (win && scenario.id !== 'secure' && !solved[scenario.id]) {
        solved[scenario.id] = true;
        AV.storage.set(solvedKey, solved);
        paintPills();
      }
    };

    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });

    function paintPills() {
      pills.forEach((p) => {
        p.classList.toggle('on', p.dataset.id === scenario.id);
        p.classList.toggle('solved', !!solved[p.dataset.id]);
      });
    }

    function select(id) {
      scenario = byId[id];
      story.replaceChildren(h('strong', {}, 'The server: '), scenario.story);
      hintBox.replaceChildren();
      hintBox.className = 'av-pg-hint';
      pipe.replaceChildren(h('div', { class: 'av-muted' }, 'Type a filename value and press Send. You\'ll see every step the server takes.'));
      resp.className = 'av-pg-resp';
      resp.replaceChildren();
      treeHost.replaceChildren();
      input.value = '';
      paintPills();
    }

    const showHint = () => {
      hintBox.className = 'av-pg-hint show';
      hintBox.replaceChildren(
        h('div', {}, '💡 ', scenario.hint),
        scenario.solution ? h('button', {
          class: 'av-btn ghost small', type: 'button',
          onClick: () => { input.value = scenario.solution; send(); },
        }, 'Show me the answer') : null);
    };

    const examples = (opts.examples || []).filter(Boolean);
    const el = h('div', { class: 'av-visual av-pg' },
      h('div', { class: 'av-visual-title' }, opts.title || (single ? `🧪 Try it: ${scenario.name}` : '🧪 Defense playground')),
      single ? null : h('div', { class: 'av-pills' }, pills),
      story,
      h('div', { class: 'av-pg-goal' }, '🎯 Goal: make the server return ', h('code', {}, '/etc/passwd')),
      h('div', { class: 'av-pg-url' },
        h('span', { class: 'av-mono av-muted' }, 'GET /loadImage?filename='), input,
        h('button', { class: 'av-btn primary', type: 'button', onClick: send }, 'Send')),
      examples.length ? h('div', { class: 'av-pg-examples' }, 'From the text: ',
        examples.map((x) => h('button', { class: 'av-chip-btn av-mono', type: 'button', onClick: () => { input.value = x; send(); } }, x))) : null,
      h('div', { class: 'av-row-btns' }, h('button', { class: 'av-btn ghost small', type: 'button', onClick: showHint }, '💡 Hint')),
      hintBox, pipe, resp, treeHost);

    select(scenario.id);
    AV.storage.get(solvedKey, {}).then((s) => { solved = s || {}; paintPills(); });
    return el;
  }

  // ---------------------------------------------------------------------------
  // Quiz
  // ---------------------------------------------------------------------------
  const QUIZ = [
    {
      q: 'The app reads files from /var/www/images/. How many ../ do you need to reach the root folder "/"?',
      options: ['1', '2', '3', '4 or more is required'],
      answer: 2,
      why: 'images → www → var → /. Three steps up. Extra ../ at the root are harmless, so attackers often add a few spares.',
    },
    {
      q: 'The app deletes "../" from your input once, without repeating. Which payload still works?',
      options: ['../../../etc/passwd', '....//....//....//etc/passwd', '/etc/passwd', '..../..../etc/passwd'],
      answer: 1,
      why: 'Removing the inner "../" from "....//" leaves "../" behind.',
    },
    {
      q: 'The filename must end with ".png". Which trick does the article suggest?',
      options: ['../../../etc/passwd.png', '../../../etc/passwd%00.png', '../../../etc/passwd/.png', '..%2f..%2fetc%2fpasswd'],
      answer: 1,
      why: 'The null byte (%00) ends the string for the low-level file API, while the check still sees ".png" at the end.',
    },
    {
      q: 'What does %252e%252e%252f become after ONE URL-decode?',
      options: ['../', '%2e%2e%2f', '%252e%252e%252f', '..%2f'],
      answer: 1,
      why: '%25 is the code for "%". One decode turns %252e into %2e, and a second decode would turn it into ".".',
    },
    {
      q: 'Which is the most effective prevention?',
      options: [
        'Strip ../ from user input',
        'Block requests that contain "etc"',
        'Avoid passing user input to filesystem APIs; otherwise allowlist and check the canonical path',
        'Use HTTPS',
      ],
      answer: 2,
      why: 'Filters can be bypassed, as you saw. Not touching the filesystem with user input, or validating the canonical path against the base folder, removes the problem.',
    },
  ];

  // ---------------------------------------------------------------------------
  // Topic registration
  // ---------------------------------------------------------------------------
  // Maps lesson paragraphs to the simulator scenario that demonstrates them.
  const CARD_SCENARIOS = [
    [/absolute path from the filesystem root/i, 'absolute'],
    [/nested traversal sequences/i, 'nested'],
    [/URL encoding|double URL encoding/i, 'encoded'],
    [/start with the expected base folder/i, 'prefix'],
    [/end with an expected file extension/i, 'suffix'],
    [/getCanonicalPath/i, 'secure'],
  ];

  // Heuristic for inline code worth offering as a one-click example payload.
  const payloadLike = (s) => /\.\.|%2e|%00|^\/etc|^filename=/i.test(s);

  AV.registerTopic({
    id: 'path-traversal',
    match: (loc) => /path-traversal|directory-traversal/i.test(loc.pathname),

    // Force a card break at each documented obstacle so its simulator sits beside its explanation.
    breakBefore: (el) => CARD_SCENARIOS.some(([re]) => re.test(AV.text(el))),

    cardExtras(card) {
      const text = card.nodes.map((n) => AV.text(n)).join(' ');
      const hit = CARD_SCENARIOS.find(([re]) => re.test(text));
      if (!hit) return [];
      const examples = card.nodes
        .flatMap((n) => [...n.querySelectorAll?.('code') || []])
        .map((c) => AV.text(c).replace(/^filename=/, ''))
        .filter(payloadLike);
      return [Playground({ scenarios: [hit[1]], examples: [...new Set(examples)] })];
    },

    extraCards() {
      return [
        {
          kind: 'custom',
          sectionTitle: 'Practice',
          subtitle: 'Defense playground',
          intro: 'Every defense from the article, one per tab. Try to beat each one. Solved tabs get a ✓.',
          render: () => Playground({ scenarios: SCENARIOS.map((s) => s.id) }),
        },
        {
          kind: 'custom',
          sectionTitle: 'Practice',
          subtitle: 'Quick check',
          intro: 'Five questions. If you can answer these, you\'ve got the core ideas.',
          render: () => AV.Quiz(QUIZ),
        },
      ];
    },
  });

  AV.pathTraversal = { runPipeline, SCENARIOS, Playground, FlowDiagram };
})();
