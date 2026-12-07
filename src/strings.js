/*
  Stem Blocks: all words shown on screen or read by screen readers.
  To translate the app, copy this file, change the words on the right side,
  and keep everything on the left side the same. Words inside ${...} are
  filled in by the app.
*/
var SB_STRINGS = {
  lang: "en",
  appName: "Stem Blocks",
  pageTitle: "Stem Blocks: Essay Builder",

  // Top bar
  undo: "Undo",
  redo: "Redo",
  reset: "Reset",

  // Status line
  statusSaved: "Saved in this browser on this device",
  statusSavedAt: (time) => `Last saved ${time}`,
  statusNotYet: "Starts saving when you type",
  statusNotSaved: "Not saved. Copy or download before you close.",
  noticeInvalid: "We couldn't open the essay saved here, so you have a fresh page.",
  dismiss: "Dismiss",
  sharedTip: "On a shared computer? Use Reset when you finish, so the next person can't see your essay.",

  // Other tab
  conflictChanged: "Your essay was changed in another tab.",
  conflictDeleted: "Your essay was deleted in another tab.",
  conflictLoad: "Load the other version",
  conflictKeep: "Keep this version",
  announceConflict: "Your essay was changed in another tab. Choose which version to keep.",

  // Palette
  paletteLabel: "Sentence stems",
  categoriesLabel: "Stem groups",
  stemsIn: (cat) => `${cat} stems`,
  addStem: (text) => `Add: ${text}`,
  addToMenu: "Add to which paragraph?",
  closeStems: "Close stems",
  dragHint: "Drag to move, or use the buttons.",
  paletteHint: "Tap a stem to add it, or drag it into a paragraph.",

  // Workspace
  workspaceHeading: "Workspace",
  paragraphCount: (n) => (n === 1 ? "1 paragraph" : `${n} paragraphs`),
  paragraphName: (i, name) => `Paragraph ${i}: ${name}`,
  titleLabel: "Essay",
  titlePlaceholder: "Type your title",
  intro: "Introduction",
  body: "Body",
  bodyN: (n) => `Body ${n}`,
  conclusion: "Conclusion",
  addParagraph: "Add paragraph here",
  addParagraphAfter: (name) => `Add a body paragraph after ${name}`,
  removeParagraph: (name) => `Remove paragraph: ${name}`,
  dropEmpty: (name) => `Drag ${/^[aeiou]/i.test(name) ? "an" : "a"} ${name} block here`,
  dropEmptyAny: "Drag a block here",
  dropMore: "Drop the next block here",
  moveUp: "Move up",
  moveDown: "Move down",
  duplicate: "Duplicate",
  deleteBlock: "Delete",
  blockLabel: (i, n, parts) => `Block ${i} of ${n}: ${parts}.`,
  slotEmpty: "empty",

  // Preview side
  previewHeading: "My essay so far",
  previewEmpty: "Your essay shows up here as you add stems.",
  titleBlank: "essay title",
  words: (n) => (n === 1 ? "1 word" : `${n} words`),
  blanksLeft: (n) => (n === 0 ? "All blanks filled." : n === 1 ? "1 blank left to fill." : `${n} blanks left to fill.`),
  copy: "Copy essay",
  print: "Print",
  download: "Download .txt",
  readAloud: "Read aloud",
  stopReading: "Stop reading",
  speakBlank: "blank",
  defaultFilename: "my-essay",
  checklistHeading: "Essay checklist",
  needsSource: "(needs a source)",
  checkDone: "done",
  checkNotDone: "not done yet",
  checkNeedsSource: "needs a source",
  coachHeading: "Coach tip",
  coach: {
    intro: "Start strong. Add a Hook & Intro stem to grab your reader and say what your essay is about.",
    main: "What is your big idea? Add a Main Ideas stem and fill in every blank.",
    evidence: "Back it up. Add an Evidence stem and fill in every blank.",
    evidenceSource: "Your Evidence block needs a source. Try the name of a book, article, or website you read.",
    explain: "Tell the reader why your evidence matters. Add an Explain It stem.",
    conclusion: "Finish strong. Add a Conclusion stem that sums up your main point."
  },
  coachDone: "Every checklist item is done. Read your essay out loud, then copy or download it.",

  // Copy fallback
  copyFallbackTitle: "Copy your essay",
  copyFallbackBody: "Your browser blocked copying. Select all the text below and copy it.",
  close: "Close",

  // Reset dialog
  resetTitle: "Delete this essay?",
  resetBody: "This removes your essay from this browser. You can't undo this.",
  resetConfirm: "Delete essay",
  resetCancel: "Keep writing",

  // Screen reader messages
  announceAdded: (name) => `Block added to ${name}.`,
  announceMoved: (i, n, name) => `Moved to ${name}, block ${i} of ${n}.`,
  announceDuplicated: "Block duplicated.",
  announceDeleted: "Block deleted. Press Undo to bring it back.",
  announceParagraphAdded: (name) => `${name} added.`,
  announceParagraphRemoved: (name) => `${name} removed. Press Undo to bring it back.`,
  announceUndo: "Undone.",
  announceRedo: "Redone.",
  announceNothingToUndo: "Nothing to undo.",
  announceNothingToRedo: "Nothing to redo.",
  announceDropCancelled: "Move canceled.",
  announceSaveFailed: "Not saved. Copy or download before you close.",
  announceDeletedEssay: "Essay deleted.",
  announceCopied: "Essay copied.",
  announceDownloaded: "Download started.",
  announceLoaded: "Loaded the other version.",
  announceKept: "Kept this version.",
  announceCheck: (label, done) => `Checklist: ${label} ${done ? "done" : "not done"}.`
};
