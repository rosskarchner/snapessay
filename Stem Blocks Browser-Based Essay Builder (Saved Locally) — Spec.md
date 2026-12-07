# Stem Blocks: Browser-Based Essay Builder (Saved Locally) — Spec

Nov 20, 2026 · @Ross

## Overview and goals

Stem Blocks Lite is one static web page where a 7th grader snaps sentence-stem blocks into a short informational essay, and the essay saves itself in that browser, so it is still there when the student comes back. Nothing is uploaded or sent anywhere.

**Goals**

- A student builds a three-paragraph essay (introduction, body, conclusion) from stems in one class period, and can close the tab and pick up later in the same browser.
- The tool needs no account and no server. The essay is kept in the browser's local storage on the student's own device, so no student data leaves it.
- One Reset button, behind a confirmation dialog, deletes the saved essay.
- A teacher can host it as plain files on a school site.

**Same design as the mockup.** It keeps the three-pane layout: a stem palette on the left, a block workspace in the center, and a live essay preview with a checklist on the right.

**Audience.** Grades 6 to 8 on school Chromebooks, tablets, and laptops.

## Storage, privacy, and reset

The essay is saved to the browser's local storage on the student's own device and is never sent anywhere. One Reset button, behind a confirmation dialog, deletes it.

**What is saved**

- One localStorage entry, `stemblocks:v1`, holding the essay as JSON: a schema version, a last-saved time, the title, and every paragraph, block, and slot value.
- Nothing else. Undo history and screen state stay in memory. The app sets no cookies and uses no sessionStorage, IndexedDB, Cache Storage, or service workers.

**What is never done**

- Essay text never appears in the URL.
- The app makes no network requests: no fetch, XHR, WebSocket, beacons, analytics, error reporting, or third-party fonts and scripts.
- The clipboard is write-only and used only when the student clicks Copy essay.

**Saving and loading**

1. Autosave runs 500 ms after the last change, and again when the tab is hidden or closed.
2. On load, the app checks the saved entry: the version is known, every stem id exists in the bundled list, every slot is text of at most 120 characters, and there are at most six paragraphs. If it passes, the essay is restored.
3. If the check fails, the page opens blank with a one-line notice. The bad entry is overwritten on the next save.
4. If storage is unavailable or full, the app keeps working in memory, and the status line says: "Not saved. Copy or download before you close."
5. If another tab changes the saved essay, this tab offers two choices: Load the other version, or Keep this version. It does not save over the other tab's work until the student chooses.

**Reset**

- A Reset button sits in the top bar. One click opens a dialog titled "Delete this essay?" that says "This removes your essay from this browser. You can't undo this." It has two buttons: Delete essay and Keep writing.
- Focus starts on Keep writing. Esc and a click outside also cancel and leave the essay unchanged.
- Delete essay removes the `stemblocks:v1` entry, blanks the page, clears undo history, and tells screen readers "Essay deleted."
- Reset touches only the app's own entry.

**Shared computers.** The next person to open the page in the same browser profile can see a saved essay. The status line says the essay is saved on this device, and teachers can ask students on shared Chromebooks to use Reset before they log out.

**How this is enforced**

1. A Content-Security-Policy tag blocks all outbound connections: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'`.
2. All fonts, icons, and stem data ship with the app. The mockup's web font is replaced by a bundled font or a system font stack.
3. A build check fails on any network call, and on any storage use outside one storage module that reads and writes only `stemblocks:v1`.
4. Every text input sets `autocomplete="off"` so the browser does not save entries as form history.
5. Manual check before release: after a full session, the DevTools Application panel lists exactly one localStorage entry, and the Network panel shows only the initial page load.

## Core user flows

A student can go from a blank page to a copied essay in seven steps, with no setup.

**Build an essay**

1. The page opens with an empty title field and three paragraph stacks: Introduction, Body, and Conclusion. Each stack has a hat block and an empty drop zone.
2. The student picks a category in the left column (Hook & Intro, Main Ideas, Evidence, Explain It, Transitions, Conclusion). The flyout lists that category's stems.
3. The student drags a stem into a paragraph, or selects it and presses Enter. It snaps under the last block in that stack.
4. The student clicks a white slot and types. Slots grow to fit the text.
5. The preview on the right rewrites itself on every keystroke. Empty slots show as highlighted brackets, such as \[source name\].
6. The checklist ticks off Hook and thesis, Main idea, Evidence, Explanation, and Conclusion. The coach tip names the first unmet item.
7. The student clicks Copy essay, Print, or Download .txt to take the work out of the page.

**Edit the stack.** Blocks can be dragged to reorder, moved with Move up and Move down buttons, duplicated, or deleted. The student can add up to six paragraphs. Undo and redo cover the last 50 actions in the current visit and are not saved.

**Leave and return.** Closing the tab loses nothing, because the essay was saved as the student typed. Reopening the page in the same browser restores the title, every paragraph, and every slot. Undo history does not carry over.

**Reset.** The Reset button in the top bar deletes the saved essay after a confirmation dialog, as described in the storage section.

## Functional requirements

Fifteen requirements cover the palette, the blocks, the preview, the coaching, and saving, and every one works without a network.

| ID | Area | Requirement |
| --- | --- | --- |
| FR-1 | Palette | Six color-coded categories, each listing its stems from the bundled stem list, with no limit on how many. Picking a category swaps the flyout, which scrolls when the list is long. |
| FR-2 | Blocks | One block per stem. The stem's wording is fixed and not editable; only its slots are. |
| FR-3 | Slots | Plain text only, up to 120 characters. Pasted formatting and line breaks are stripped. |
| FR-4 | Snapping | A block dropped within 24 px of a stack's bottom, or between two blocks, snaps in. Anywhere else, it returns to where it came from. |
| FR-5 | Paragraphs | Three on load (Introduction, Body, Conclusion). Students can add Body paragraphs up to six total and remove down to one. |
| FR-6 | Preview | Joins each block's wording and slot values into sentences, grouped by paragraph. Empty slots appear as highlighted \[slot label\]. Updates within 100 ms of typing. |
| FR-7 | Sentence cleanup | The preview capitalizes the first letter of each sentence and trims extra spaces. It never rewrites the student's words. |
| FR-8 | Checklist | Five items, one per category. An item is done when a block of that category has every slot filled. Evidence also requires its source slot to be non-empty. |
| FR-9 | Coach tip | One message at a time about the first unmet checklist item, chosen from a fixed bundled list. No generated text. |
| FR-10 | Word count | Counts the words in stems and filled slots. Bracketed placeholders are excluded. |
| FR-11 | Undo and redo | The last 50 actions, held in memory. Keyboard shortcuts Ctrl or Cmd + Z and Shift + Z. |
| FR-12 | Read aloud | Speaks the preview using only on-device voices. If none are available, the button is hidden, because some browsers route cloud voices through a server. |
| FR-13 | Export | Copy essay, Print, and Download .txt, as described in the export section. |
| FR-14 | Autosave | Saves the essay to localStorage 500 ms after the last change, and again when the tab is hidden or closed. Restores it on the next visit. |
| FR-15 | Reset | One Reset button opens a confirmation dialog. Confirming deletes the saved essay and returns the page to its blank state. |

## Data model and saved format

The app state is one plain object held in a single variable. Only its essay part is saved, as JSON under one localStorage key.

```js
// Bundled with the app: read-only
stems = [{
  id: "ev-according", category: "evidence",
  parts: ["According to ", "{source}", ", ", "{claim}", "."],
  slots: {
    source: { label: "source name", isSource: true },
    claim:  { label: "your evidence" }
  }
}]

// Saved to localStorage under "stemblocks:v1" as JSON
essay = {
  version: 1,
  savedAt: "2026-11-20T14:05:00Z",   // drives the "Saved at" label
  title: "",
  paragraphs: [{
    id: "p1", kind: "intro",
    blocks: [{ id: "b1", stemId: "ev-according", values: { source: "", claim: "" } }]
  }]
}

// Kept in memory only: lost when the tab closes
session = {
  history: { undo: [], redo: [] },   // at most 50 snapshots
  ui: { category: "intro", dragging: null, selectedBlock: null },
  storage: "ok"                      // "ok" | "off" | "full"
}
```

**Rules**

- Every change goes through one update function that returns a new essay and pushes the old one onto the undo list.
- Block and paragraph ids come from a counter. On load, the counter restarts at one more than the highest saved id, so ids stay unique.
- The preview, checklist, coach tip, and word count are computed from the essay on each change and never stored.
- Only the `essay` object is saved. Undo history and screen state are not.
- A saved entry with an unknown version, an unknown stem id, or a slot that is not text is rejected, and the page opens blank with a notice.

## Architecture and tech constraints

The app ships as one HTML file, one script, one stylesheet, and one stem list, with no server and no runtime dependency on any outside host.

| Piece | Job | Constraint |
| --- | --- | --- |
| Stem list | Read-only catalog of stems by category and grade level | A plain text file teachers can edit. Loaded as a script, not fetched. |
| State store | Holds state, applies updates, manages undo and redo | Pure functions. Does not touch storage. |
| Renderer | Draws the palette, workspace, preview, and checklist from state | Plain JavaScript, or a small framework bundled and pinned locally. No CDN. |
| Input controller | Pointer drag, touch drag, and keyboard moves | Uses Pointer Events. Every drag action also has a button or key equivalent. |
| Exporter | Builds the text for copy, print, and download | Runs only when the student clicks. |
| Storage module | Reads, validates, writes, and deletes the one saved essay | The only code allowed to use localStorage, and only the key stemblocks:v1. Reports when storage is unavailable or full. |

**Constraints**

- **Browsers:** the latest two major versions of Chrome, Edge, Safari, and Firefox, including ChromeOS.
- **Size:** under 150 KB in total, with icons as inline SVG.
- **Hosting:** any static host. Opening from a local folder also works, but some browsers do not keep saved data for local files, so a hosted copy is safer.
- **Screens:** usable from 360 px wide. Under 700 px the three panes stack, and the palette becomes a bottom sheet.
- **Speed:** first interaction within one second on a typical school Chromebook.

## Getting work out safely

Copying, printing, and downloading are how a student takes an essay off this browser, because local storage stays on one device in one browser profile.

| Action | Output | Behavior |
| --- | --- | --- |
| Copy essay | Plain text: the title on the first line, then each paragraph separated by a blank line | Writes to the clipboard on click only. If the browser blocks it, a selectable text box appears instead. |
| Print | The title and essay only, with no palette, workspace, or checklist | Uses the browser's print dialog through a print stylesheet. Students can choose Save as PDF there. |
| Download .txt | The same text as Copy essay | Built in memory on click and offered as a download. The filename comes from the title, defaulting to my-essay.txt. |

Unfilled slots appear as \[slot label\] in all three outputs, so gaps stay visible. A one-line notice tells the student how many blanks remain.

**Warnings**

- A permanent line under the top bar says "Saved in this browser on this device" and shows the last-saved time. It replaces the mockup's "Saved a moment ago" text. If storage fails, it says "Not saved. Copy or download before you close."
- The browser's leave-page prompt appears only when saving has failed and the essay contains text. Otherwise closing the tab is safe.
- Reset asks for confirmation in the page and states that the saved essay cannot be recovered.
- Printing or downloading never clears the essay automatically.

## Accessibility and device support

Dragging is never the only way to do anything, so keyboard, screen reader, and touch users get the same tool.

- **Keyboard:** every stem has an Add to paragraph button that opens a short menu of paragraphs. Blocks have Move up, Move down, Duplicate, and Delete buttons. Drag with the mouse is an extra, not a requirement. Esc cancels any move. The Reset dialog opens with focus on Keep writing, keeps focus inside while open, and returns it to the Reset button; Esc closes it without deleting.
- **Screen readers:** each paragraph is a list, and each block's label reads the whole sentence with its slot states, such as "Block 2 of 3: Many people don't realize that, surprising fact, empty." A polite live region announces adds, moves, deletes, failed saves, and a completed reset.
- **Slots:** real text inputs with an accessible name taken from the slot label.
- **Preview and checklist:** the preview is not announced on each keystroke. Checklist changes are announced politely and debounced.
- **Color:** text meets a 4.5:1 contrast ratio. Categories are identified by color, a distinct shape icon, and a text label, never by color alone.
- **Touch:** targets are at least 44 px. Touch drag starts after a 150 ms press, and tap-to-add works as the alternative.
- **Motion:** the tilt and shadow on a dragged block are turned off when the device asks for reduced motion.
- **Zoom and text size:** the layout reflows at 200% browser zoom with no sideways scrolling.
- **Language:** all interface text sits in one strings file, written at about a 6th-grade reading level, so a translation can be added without code changes.

## Acceptance criteria and test plan

The first release is done when every check below passes on a school Chromebook and on one desktop browser.

**Storage and privacy**

- [ ] After a full session, the DevTools Application panel shows exactly one localStorage entry (`stemblocks:v1`) and no cookies, sessionStorage, IndexedDB, or Cache Storage entries.
- [ ] The Network panel shows only the initial load. Copy, Print, Download, and Reset add no requests.
- [ ] Typing an essay, closing the tab, and reopening the page restores the title, every paragraph, and every slot value.
- [ ] A change is saved within one second, and again when the tab is hidden.
- [ ] Reset opens a confirmation dialog. Keep writing and Esc leave the essay unchanged. Delete essay removes the saved entry and blanks the page.
- [ ] With storage disabled or full, the app still works, and the status line says the essay is not saved.
- [ ] A saved entry with a wrong version or an unknown stem id opens as a blank page with a notice, and never breaks the app.
- [ ] A change made in a second tab gives the first tab the Load or Keep choice.
- [ ] The build fails on any network call, and on storage use outside the storage module.

**Function**

- [ ] The preview text matches expected output for ten fixture essays, including empty slots, a question-mark stem, and the quotation stem.
- [ ] Copy essay, Download .txt, and the preview contain identical text for the same state.
- [ ] Print shows only the title and the essay.
- [ ] Pasting formatted text into a slot yields plain text of at most 120 characters.
- [ ] Undo and redo cover 50 actions, and the 51st oldest is dropped.
- [ ] The checklist marks Evidence complete only when the source slot has text.

**Access and fit**

- [ ] A full three-paragraph essay can be built with the keyboard alone.
- [ ] An automated accessibility scan reports no critical issues, and a manual pass with ChromeVox and VoiceOver reads each block as a full sentence.
- [ ] The layout works at 360 px and 1440 px wide, and at 200% zoom.
- [ ] The total download is under 150 KB.

## Out of scope and open questions

Version 1 leaves out anything that needs a server, and five questions remain open.

**Out of scope for v1**

- Accounts, syncing across devices, share links, and teacher dashboards
- Grading or any feedback generated by a model, since both need a network
- Real-time collaboration
- Importing existing essays
- Essay types other than informational

**Open questions**

1. **Spellcheck.** Browser spellcheck helps students, but some browsers' enhanced spellcheck sends text to a server. The default here is to leave it on and let school IT manage the browser setting. Should the app turn it off instead?
2. **Several essays.** This spec saves one essay per browser. Should students be able to keep more than one and switch between them?
3. **Shared Chromebooks.** A saved essay stays for the next person who opens the page in the same browser profile. Is the Reset reminder enough, or should the app clear an essay after a set number of days?
4. **Teacher-edited stems.** Teachers can edit the bundled stem file today. A page that loads a stem file into memory for one session is possible. Is it needed?
5. **First-load network.** With no service worker, the first load needs a connection. Is that acceptable for classrooms with unreliable Wi-Fi, or should the school hand out a local copy?
