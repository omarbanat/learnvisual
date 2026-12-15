# LearnVisual

<img src="icons/icon128.png" width="64" align="right" alt="">

**Learn by seeing, not just reading.**

LearnVisual is a Chrome extension that turns long, text-heavy online lessons into short interactive cards: animations, diagrams, hands-on mini-labs, quizzes and recaps, built right on top of the page you're studying.

The goal is to work across learning platforms. Each platform is a small module that knows how to read its pages, and each topic can add its own visuals and exercises.

**Supported today:** PortSwigger Web Security Academy (topic pages and learning paths), with deep interactive content for path traversal. More platforms and topics are planned.

> Unofficial. Not affiliated with or endorsed by any of the platforms it supports.

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose this folder.
4. Open any page under `https://portswigger.net/web-security/`, then click **▶ Interactive lesson** (bottom right) or the toolbar icon.

After you change code, click the ↻ reload icon on the extension card and refresh the Academy page.

## What it does

**On every Academy page**
- Splits the article into short cards, one idea each, with a section progress bar. Use ← → to move, Esc to close.
- **Skim mode** (press S) shows only the first sentence of long paragraphs. Click **more** to expand one.
- Shows a colour-coded breakdown of every URL in a code block. Click a part to see what it does, with payloads flagged.
- Adds a **✨ See this interactively** button under code blocks on the normal page.
- Ends with a recap card, and remembers where you stopped.

**Path traversal lessons**
- **Request-flow animation**: browser → app → filesystem, in normal and attack mode.
- **Folder-tree animation**: watch each `../` climb a level. You can edit the payload.
- **/etc/passwd explainer**: click a field to see what it means.
- **Mini-lab under each obstacle** (blocked `../`, stripped once, double-encoding, required prefix, `.png` + null byte), showing every step the server takes on your input.
- **Defense playground** with all scenarios, including the secure version, plus a 5-question quiz.

## Adding another topic

Copy `src/topics/path-traversal.js` and call `AV.registerTopic({ id, match, breakBefore, cardExtras, extraCards })`.
To make a new kind of code block interactive, call `AV.registerVisual({ id, priority, test, render })`.
Then add the file to `content_scripts.js` in `manifest.json`, before `src/player.js`.

## Files

| File | Purpose |
| --- | --- |
| `src/lesson.js` | Splits the article into sections and cards |
| `src/player.js` / `player.css` | The full-screen card player (Shadow DOM, so the site's CSS doesn't interfere) |
| `src/visuals/url-anatomy.js` | URL breakdown (all topics) |
| `src/visuals/traversal.js` | Fake filesystem, path resolution, folder-tree animation |
| `src/topics/path-traversal.js` | Flow diagram, passwd explainer, defense pipeline, quiz |
| `src/components/quiz.js` | Reusable quiz |
| `icons/logo.svg` | Logo source for 48px and up. Text goes into a glass lens and comes out as diagram shapes |
| `icons/logo-small.svg` | Simplified logo for 16px and 32px |
