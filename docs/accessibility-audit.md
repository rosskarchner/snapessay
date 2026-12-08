# Accessibility audit

December 8, 2026. Automated checks and a scripted screen-reader pass, before any
testing with blind students or a screen reader by hand.

## What runs automatically now

- **axe-core** (WCAG 2.0, 2.1 and 2.2, levels A and AA, plus best practices) runs
  inside the tests, and any finding fails them:
  - `npm run smoke` (on every Amplify build): an empty essay, an essay with blocks,
    the Add menu, a paragraph in free writing, and the Reset dialog.
  - `test/e2e.js`: the teacher's home, the new-assignment form, an assignment page,
    sign-up from a join link, the student's home, the student editor, the submit
    dialog, the roster, a teacher reading an essay, and a returned essay.
- **`scripts/a11y-audit.js`** (run by hand: `node scripts/a11y-audit.js [url]`):
  - axe on 15 public screens and states, including the phone width.
  - The heading and landmark outline of each screen.
  - The full Tab order, with the role and name a screen reader would read at each stop.
  - A keyboard-only writing session that logs every spoken announcement, including
    while typing one character at a time.

## Fixed in this pass

| Finding | Fix |
| --- | --- |
| Stem buttons were named "Add: Although many people think [common belief], the truth is [your main point]", which doesn't match the words on screen. Voice-control users say what they see (WCAG 2.5.3) | The name is now the visible words. The blanks are read as the description: "Blanks: common belief, your main point." |
| "Add paragraph here" and "Back to blocks" had names that didn't start with their visible text | Their names now start with the visible text |
| The editor had no `<h1>`, and the status line sat outside any landmark | The editor is now the `main` landmark with a heading ("Your essay", or "Reading Maya's essay" for a teacher) |
| The essay title field was announced as "ESSAY" | Now "Essay title" |
| Two links in a row were both named "Stem Blocks" in Try it | The back link is now "Home" |
| The roster's last column had an empty header | Now "Goals" |

## What the scripted pass found that axe can't

Already good:
- Typing in a blank or in free writing triggers no announcements, so nothing talks
  over the student.
- After Enter on a stem, focus moves to the Add menu. After Enter on a paragraph,
  focus moves into the new block's first blank. Adding a block, undo, redo, Write
  freely and Back to blocks are all announced.
- The Reset dialog starts on its safe choice, closes with Esc and returns focus to
  Reset (the smoke test checks this). The roster's links say whose essay they open.
- Read aloud only starts when it's pressed, so it won't talk over a screen reader.

## Fixes still to make, most important first

1. **Checklist progress is never announced while typing (a bug).** The checklist
   waits 1.2 s after typing stops, then compares against its state one keystroke
   earlier. Anything that changed mid-typing is lost, so a blind student never hears
   "Hook and thesis: done". Fix: compare against the state from when typing began.
   Also announce when a word or paragraph goal is met or exceeded.
2. **A request that never returns leaves the form busy forever.** Seen once on
   preview: sign-up hung with the button disabled and no message. That's bad for
   everyone and worse with a screen reader, which hears nothing. Fix: time out
   backend calls after about 15 s, with an error message the screen reader announces.
3. **The stem palette takes a lot of Tab presses.** Seven category buttons, then
   every stem in the open category (13 in Hook & Intro) is its own Tab stop before
   the workspace. Fix:
   - Make the categories a tab list (arrow keys between them).
   - Make the stem list a single Tab stop (arrow keys inside, type-ahead by first word).
   - Add a "Skip to my essay" link.
4. **Block tools don't say which block they act on.** Move up, Move down,
   Duplicate and Delete are named only that. NVDA and JAWS announce the block's
   group label when focus enters it, but VoiceOver often doesn't. Fix: name them
   "Move down: Many people don't realize that…".
5. **Undo and redo don't say what they changed.** They announce only "Undone."
   Fix: "Undone: added a block to Introduction."
6. **Empty paragraphs aren't Tab stops.** Their drop zones are mouse targets.
   Heading navigation reaches them, but a student tabbing through hears nothing. Fix:
   an "Add a block here" button in each empty paragraph that opens the stem list.
7. **Icon buttons repeat their name as their description** (the tooltip copies the
   label), so some screen readers say it twice. Fix: keep the tooltip, but stop
   exposing it as a description.
8. **The preview's colored underlines show which part each sentence is** (hook,
   evidence, …). A screen reader reads the text but not the parts. Optional: a
   "Read my essay by parts" view.

## What only people can test

- NVDA and JAWS with Chrome on Windows, VoiceOver on a Mac and an iPad, ChromeVox on
  a school Chromebook, and a refreshable braille display.
- Blind middle schoolers and a teacher of the visually impaired. Do blocks help at
  all without sight, or should those students start in free writing and use stems
  as suggestions? Which announcements help, and which get in the way?
