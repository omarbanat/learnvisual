# LearnVisual

<img src="icons/icon128.png" width="72" align="right" alt="LearnVisual logo">

**Learn by seeing, not just reading.**

LearnVisual is a Chrome extension (Manifest V3) that turns long, text-heavy online lessons into short interactive cards. The cards add animations, diagrams, hands-on simulators, quizzes and recaps on top of the page you are already studying.

It is built to work across learning platforms. Each platform needs an adapter that finds the lesson on its pages, and each topic can add its own visuals and exercises.

| Platform | Status | Notes |
| --- | --- | --- |
| PortSwigger Web Security Academy | Supported | Topic pages and learning paths. Full interactive pack for path traversal. |
| Other platforms | Planned | Contributions welcome. See [Adding a platform](#adding-a-platform). |

> LearnVisual is an independent project. It is not affiliated with or endorsed by any platform it supports.

## Features

**Available on every supported lesson**
- **Card player:** splits the lesson into one-idea cards with a section progress bar. Navigate with `←` `→`; `Esc` closes the player.
- **Skim mode** (`S`): collapses long paragraphs to their key sentence, expandable on demand.
- **URL anatomy:** a colour-coded breakdown of every URL in a code sample, with likely attack payloads highlighted.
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
4. Open a lesson under `https://portswigger.net/web-security/`, then click the LearnVisual toolbar icon or the launcher in the bottom-right corner.

After changing the source, reload the extension in `chrome://extensions` and refresh the lesson page.

## Architecture

Content scripts load in the order listed in `manifest.json` and share a single isolated-world namespace, `AV`.

| Module | Responsibility |
| --- | --- |
| `src/util.js` | DOM factory, storage wrapper, and the visual and topic registries. Must load first. |
| `src/lesson.js` | Finds the lesson on the page (`AV.findArticle`) and builds the section and card model (`AV.buildLesson`). |
| `src/visuals/url-anatomy.js` | URL anatomy visual. Works on any platform. |
| `src/visuals/traversal.js` | Simulated filesystem, path normalisation and the animated folder tree. |
| `src/components/quiz.js` | Reusable multiple-choice quiz. |
| `src/topics/path-traversal.js` | Path traversal topic pack: flow diagram, passwd explainer, defense simulator and quiz. |
| `src/player.js`, `src/player.css` | Full-screen card player, isolated in a shadow root. |
| `src/main.js` | Entry point. Builds and mounts the player, and rebuilds when the page swaps content. |
| `src/background.js` | Toolbar action. Injects the content scripts on demand into tabs opened before installation. |

### Adding a platform

1. Add the platform's URL pattern to `content_scripts.matches` in `manifest.json`, and to the `ACADEMY` pattern in `src/background.js`.
2. Teach `AV.findArticle()` in `src/lesson.js` to find the platform's lesson container and title heading.
3. If the platform uses its own markup for code samples, extend the `isCode` check in `src/lesson.js`.

A dedicated platform-adapter registry is planned, so that each platform lives in its own file.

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

Add the new file to `content_scripts.js` in `manifest.json`, before `src/player.js`.

## Privacy

LearnVisual collects no personal data and sends nothing to any server. Lesson content is processed locally in the browser, and only reading progress and preferences are stored, in `chrome.storage.local`. See [PRIVACY.md](PRIVACY.md).

## Contributing

Bug reports and pull requests are welcome. When reporting a problem with a specific page, include its URL and what you expected to see. Please keep changes focused, and test new platform adapters on several lesson pages.

## License

[MIT](LICENSE) © 2026 Omar Banat
