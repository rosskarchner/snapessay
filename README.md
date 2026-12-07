# Stem Blocks Lite (WordBlocks)

**Live app: https://wordblocks.karchner.com**, hosted on AWS Amplify Gen 3.

A static web page where students snap sentence-stem blocks into a three-paragraph
informational essay. The essay saves only in that browser (`localStorage`, key
`stemblocks:v1`). Nothing is uploaded, and the page makes no network requests
after it loads.

## Why it exists

Sentence stems ("According to ___, ___.") are one of the most common supports
teachers give middle schoolers, multilingual learners, and students with IEPs
who freeze in front of a blank page. Most of the time they're handed out on
paper. Digital writing tools that do the same thing usually need student
accounts, send essay text to a server, or track usage. Each of those is a
privacy review a school has to get through before a single student can use it.

Stem Blocks gives students the same scaffold as a drag-and-drop editor with a
live essay preview and a checklist, and it collects **no student data at all**.
There are no accounts, no cookies, no analytics, and no server-side code. A
Content-Security-Policy plus a build-time check make sure it stays that way.

Category: **#social-good** (education). Contest materials: [submission checklist](docs/SUBMISSION.md), [article draft](ARTICLE.md), [demo video](docs/demo.mp4), [Agent Toolkit proof](docs/agent-toolkit-proof.md).

## Deploying on AWS Amplify Gen 3

The app is a static site built by `build.js`. `amplify.jsonc` tells Amplify to
run the unit tests and the build (which fails on any network or storage
violation) on every deploy, then publish `dist/`:

```
aws amplifygen3 app list                     # check credentials
aws amplifygen3 deploy                       # preview environment
aws amplifygen3 deploy -e production         # production
aws amplifygen3 domain add wordblocks.karchner.com -e production   # Route 53 detected automatically
```

Amplify issues and renews the TLS certificate and creates the Route 53 records.
The managed firewall (AWS WAF managed rules) is on by default.

**Cost to run:** the app fits in Amplify's free Basic plan. Each visit loads
about 100 KB of files, with no compute, database, or functions. The only fixed
cost is the Route 53 hosted zone ($0.50/month, already used for other
subdomains of karchner.com).

## Use it

Host the five files in `dist/` on any static site (or open `dist/index.html`
from a folder, though some browsers don't keep saved data for local files):

```
dist/index.html   page + Content-Security-Policy
dist/styles.css
dist/strings.js   every word on screen (copy this file to translate)
dist/stems.js     the stem list (teachers can edit this file)
dist/app.js       the app
```

Total size is about 95 KB.

## Develop

No dependencies. You need Node 20+, plus Chrome for the smoke test.

```
npm run build   # checks src/, then writes dist/
npm test        # unit tests: 10 preview fixtures, undo limit, paste, checklist, storage validation, build check
npm run smoke   # builds, then drives headless Chrome through the release checklist
node scripts/record-demo.js [url] [out.mp4]   # records the captioned demo video (needs Chrome + ffmpeg)
```

The build **fails** if any shipped file makes a network call (fetch, XHR,
WebSocket, beacons, external URLs, CSS imports, etc.), if any file other than
`src/storage.js` uses browser storage, or if `storage.js` uses a key other than
`stemblocks:v1`.

| Source | Job |
| --- | --- |
| `src/storage.js` | The only code that touches storage: load, validate, save, delete, and watch for other tabs |
| `src/store.js` | Essay state, pure update functions, undo/redo (50 steps, in memory) |
| `src/compose.js` | Stem parsing, preview/export text, sentence cleanup, word count, checklist |
| `src/app.js` | Rendering, drag/touch/keyboard input, export, autosave wiring |

## Editing stems

Open `stems.js` in a text editor. Instructions are at the top of the file. Blanks
are written in braces: `"According to {source name}, {your evidence}."`. Don't
change or delete an `id` that students have used, because saved essays refer to
stems by id.

## Notes and choices beyond the spec

- The app ships as five files, not three. `strings.js` and `stems.js` stay
  separate so teachers and translators can edit them without running a build.
- The mockup's "Turn into essay" and "Clean up blocks" buttons aren't in the spec,
  so they are left out. The top bar holds Read aloud, Undo, Redo, and Reset.
- On mouse and keyboard, a block's Move up, Move down, Duplicate, and Delete
  buttons appear when the block is hovered or focused. On touch screens and
  narrow widths they are always visible.
- Move up on the first block of a paragraph moves it to the end of the previous
  paragraph. Move down works the same way in the other direction.
- Sentence cleanup also removes a doubled end mark. For example, if a student
  types "why the sky is blue?" into the question stem, the stem's own "?" is
  dropped.
- Any paragraph can be removed, down to one. Removing one can be undone and does
  not ask for confirmation.
- Spellcheck is left on, which is the spec's default for open question 1.

## Still needs a manual pass before release

- An automated accessibility scan (for example, axe), plus ChromeVox and VoiceOver
- A real school Chromebook, Safari, and Firefox. Firefox doesn't support
  `field-sizing` yet, so slot widths come from the `size` attribute there.
- 200% zoom in a real browser. The smoke test checks 360, 700, and 1024 px for
  sideways scroll.
- Print preview
- Read aloud on a device that has on-device voices. Headless Chrome has none, so
  the button stays hidden there, as the spec requires.
