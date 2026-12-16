# Learn Visual

<img src="icons/icon128.png" width="72" align="right" alt="Learn Visual logo">

**Learn by seeing, not just reading.**

Learn Visual is a Chrome extension (Manifest V3) that turns long, text-heavy online lessons into short interactive cards. The cards add animations, diagrams, hands-on simulators, quizzes and recaps on top of the page you are already studying.

It is built to work across learning platforms. Each platform needs an adapter that finds the lesson on its pages, and each topic can add its own visuals and exercises.

## Supported platforms

Each platform has an adapter in `src/platforms/`. **Verified** adapters were tested against real public lesson pages. **Best effort** adapters target pages that need an account, so their selectors could not be checked; when none match, Learn Visual looks for the densest block of lesson text on the page. Please report pages where the cards look wrong.

| Platform | Pages | Status |
| --- | --- | --- |
| PortSwigger Web Security Academy | Topic pages and learning paths | Verified. Full interactive pack for path traversal. |
| OWASP Cheat Sheet Series | Cheat sheets | Verified |
| OWASP Web Security Testing Guide | Guide chapters | Verified |
| picoCTF Primer | The primer | Verified |
| MDN Web Docs | Guides, Learn area, reference | Verified |
| W3Schools | Tutorials | Verified |
| javascript.info | Tutorial chapters, translations included | Verified |
| The Odin Project | Lessons | Verified |
| Exercism | Concept pages, exercise instructions | Verified (concept pages) |
| Codecademy | Articles; lessons best effort | Verified (articles) |
| TryHackMe | Rooms (open the tasks you want first) | Best effort |
| Hack The Box Academy | Module sections | Best effort |
| CyberDefenders | Lab pages, blog | Best effort |
| LetsDefend | Course lessons | Best effort |
| PentesterLab | Exercises | Best effort |
| freeCodeCamp | Curriculum steps, News tutorials | Best effort |
| Educative | Course lessons, Answers, blog | Best effort |
| Dataquest | Lessons, blog tutorials | Best effort |
| Coursera | Reading items, video transcripts | Best effort |
| edX | Course units (opens inside the unit frame) | Best effort |
| Khan Academy | Articles | Best effort |
| Udemy | Article lectures, video transcripts | Best effort |
| LinkedIn Learning | Video transcripts | Best effort |
| Pluralsight | Guides, video transcripts | Best effort |

On video platforms the cards are built from the transcript: open the transcript panel before starting the player.

> Learn Visual is an independent project. It is not affiliated with or endorsed by any platform it supports.

## Features

**Available on every supported lesson**
- **Card player:** splits the lesson into one-idea cards with a section progress bar. Navigate with `←` `→`; `Esc` closes the player.
- **Skim mode** (`S`): collapses long paragraphs to their key sentence, expandable on demand.
- **URL anatomy:** a colour-coded breakdown of every URL in a code sample, with likely attack payloads highlighted.
- **Charts and sortable tables:** every table can be sorted by clicking a column header. A table with numbers also gets a bar chart, where you pick the column to plot and the sort order.
- **Step-by-step walkthroughs:** numbered instructions become a timeline you can step through and tick off.
- **SQL anatomy:** queries are split into colour-coded clauses that explain themselves when clicked. An animation shows the order the database actually runs them in. Always-true conditions, `UNION`, comments and unclosed quotes are flagged as injection signs.
- **HTTP anatomy:** raw requests and responses are laid out line by line, with an explanation of each header, including the security pitfalls of headers such as `Host`, `X-Forwarded-For` and `Transfer-Encoding`.
- **Regex explainer and tester:** a regular expression (JavaScript, `new RegExp`, or Python's `re`) is broken into explained pieces, with a live tester that highlights matches and capture groups. Patterns prone to catastrophic backtracking are explained rather than run.
- **JSON explorer:** a collapsible tree. Click any value to get the code path that reaches it, such as `data.users[0].name`.
- **HTML playground:** HTML samples get an editable copy beside a live preview. The preview is sandboxed: no scripts, no network requests.
- **Key-terms flashcards:** the terms a lesson puts in bold become a fill-in-the-blank deck at the end of the lesson.
- **Inline entry points:** a "See this interactively" button under each code sample on the normal page.
- **Recap and resume:** a summary card at the end, and reading progress saved per lesson.

**Topic pack: path traversal**
- Request-flow animation (browser → application → filesystem), in normal and attack mode.
- Folder-tree animation of how each `../` resolves. The path can be edited and replayed.
- `/etc/passwd` field explainer.
- Defense-pipeline simulator, shown beside each obstacle described in the lesson: blocked sequences, non-recursive stripping, double URL-decoding, required prefix, required extension with null-byte truncation, and canonical-path validation.
- Practice playground with saved progress, and a five-question quiz.

## Installation

**Chrome Web Store:** pending review.

**From source:**
1. Clone this repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder.
4. Open a lesson on a [supported platform](#supported-platforms), then click the Learn Visual toolbar icon or the launcher in the bottom-right corner.

After changing the source, reload the extension in `chrome://extensions` and refresh the lesson page.

## Architecture

Content scripts load in the order listed in `manifest.json` and share a single isolated-world namespace, `AV`.

| Module | Responsibility |
| --- | --- |
| `src/util.js` | DOM factory, storage wrapper, and the visual, enhancer and topic registries. Must load first. |
| `src/lesson.js` | Finds the lesson on the page (`AV.findArticle`) using the platform adapter, a video transcript or the densest block of prose, and builds the section and card model (`AV.buildLesson`). |
| `src/platforms/*.js` | One adapter per platform: where the site keeps its lessons, titles, code samples and callouts. |
| `src/visuals/url-anatomy.js` | URL anatomy visual. Works on any platform. |
| `src/visuals/table-chart.js`, `steps.js` | Block enhancers: sortable tables with a bar-chart view, and step-through numbered lists. |
| `src/visuals/sql-anatomy.js`, `http-message.js`, `regex-tester.js`, `json-tree.js`, `html-preview.js` | Code-sample visuals for SQL, raw HTTP, regular expressions, JSON and HTML. Work on any platform. |
| `src/visuals/traversal.js` | Simulated filesystem, path normalisation and the animated folder tree. |
| `src/components/quiz.js` | Reusable multiple-choice quiz. |
| `src/components/flashcards.js` | Key-terms flashcard deck, built from the lesson's bold terms. |
| `src/topics/path-traversal.js` | Path traversal topic pack: flow diagram, passwd explainer, defense simulator and quiz. |
| `src/player.js`, `src/player.css` | Full-screen card player, isolated in a shadow root. |
| `src/main.js` | Entry point. Builds and mounts the player, and rebuilds when the page swaps content. |
| `src/background.js` | Toolbar action. Injects the content scripts on demand into tabs opened before installation. Supported URLs come from the manifest's content-script matches. |

### Adding a platform

1. Create `src/platforms/<id>.js`:

   ```js
   AV.registerPlatform({
     id: 'example',
     name: 'Example Academy',
     hosts: ['learn.example.com'],             // exact hostnames, or '*.example.com'
     path: /^\/lessons\//,                     // optional: only these pages
     container: ['.lesson-body', 'article'],    // lesson body, tried in order
     title: ['.lesson-body h1'],                // optional: defaults to the first <h1>
     code: '.code-sample',                      // optional: extra code-block selector
     skip: '.ad, .quiz-answer',                 // optional: chrome to leave out
     callout: '.note, .warning',                // optional: boxes shown as callouts
     transcript: { cue: '.transcript-line' },   // optional: for video lessons
     heuristic: true,                           // optional: fall back to the densest prose block
   });
   ```

   The full contract is documented above `AV.registerPlatform` in `src/util.js`. A site with an unusual layout can supply `find()` instead, as `src/platforms/portswigger.js` does.
2. Add the file to both `content_scripts` entries in `manifest.json`, after `src/lesson.js`, and add the site's URL pattern to `matches` and its origin to `web_accessible_resources`.
3. Test on several lesson pages, and on a catalogue or dashboard page of the same site, which should get no launcher.

### Adding a topic pack

Create a file under `src/topics/` that calls:

```js
AV.registerTopic({
  id: 'sql-injection',
  match: (location) => /sql-injection/.test(location.pathname),
  breakBefore: (el) => false,       // optional: force card breaks at specific paragraphs
  cardExtras: (card, player) => [], // optional: elements appended to a card
  extraCards: (player) => [],       // optional: practice cards added after the lesson
});
```

To make a new kind of code sample interactive, register a visual:

```js
AV.registerVisual({ id, priority, test: (codeText, ctx) => boolean, render: (codeText, ctx) => Element });
```

To make other blocks interactive (tables, lists), register an enhancer. The highest-priority match replaces the block in the card:

```js
AV.registerEnhancer({ id, priority, test: (el) => boolean, render: (clone, el) => Element });
```

Add the new file to `content_scripts.js` in `manifest.json`, before `src/player.js`.

## Privacy

Learn Visual collects no personal data and sends nothing to any server. Lesson content is processed locally in the browser, and only reading progress and preferences are stored, in `chrome.storage.local`. See [PRIVACY.md](PRIVACY.md).

## Contributing

Bug reports and pull requests are welcome. When reporting a problem with a specific page, include its URL and what you expected to see. Please keep changes focused, and test new platform adapters on several lesson pages.

## License

[MIT](LICENSE) © 2026 Omar Banat
