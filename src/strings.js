/*
  Stem Blocks: all words shown on screen or read by screen readers.
  To translate the app, copy this file, change the words on the right side,
  and keep everything on the left side the same. Words inside ${...} are
  filled in by the app.
*/
function goalRange(min, max) {
  if (min != null && max != null) return min === max ? `${min}` : `${min}–${max}`;
  return min != null ? `at least ${min}` : `up to ${max}`;
}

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
  stemBlanks: (labels) => (labels.length === 1 ? `Blank: ${labels[0]}.` : `Blanks: ${labels.join(', ')}.`),
  addToMenu: "Add to which paragraph?",
  closeStems: "Close stems",
  dragHint: "Drag to move, or use the buttons.",
  paletteHint: "Tap a stem to add it, or drag it into a paragraph.",

  // Workspace
  workspaceHeading: "Workspace",
  paragraphCount: (n) => (n === 1 ? "1 paragraph" : `${n} paragraphs`),
  paragraphName: (i, name) => `Paragraph ${i}: ${name}`,
  titleLabel: "Essay",
  titleAria: "Essay title",
  editorHeading: "Your essay",
  titlePlaceholder: "Type your title",
  intro: "Introduction",
  body: "Body",
  bodyN: (n) => `Body ${n}`,
  conclusion: "Conclusion",
  addParagraph: "Add paragraph here",
  addParagraphAfter: (name) => `Add paragraph here, after ${name}`,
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
  announceCheck: (label, done) => `Checklist: ${label} ${done ? "done" : "not done"}.`,

  // Free writing
  writeFreely: (name) => `Write ${name} in your own words`,
  freeChip: "Your own words",
  freePlaceholder: "Write this paragraph in your own words.",
  freeHint: "Your blocks turned into text you can change any way you like. \"Back to blocks\" brings back the blocks you had; changes to the text are not kept.",
  announceFreeText: (name) => `${name} is now text you can edit. Back to blocks brings back the blocks you had.`,
  backToBlocks: (name) => `Back to blocks: put ${name} back into the blocks you had (changes to the text are not kept)`,
  backToBlocksShort: "Back to blocks",
  announceBackToBlocks: (name) => `${name} is back to blocks. Press Undo to get your text back.`,
  announceNoBlockParagraphs: "Every paragraph is in your own words now. Add a paragraph to use blocks.",

  // Saving to an account
  statusCloudSaved: "Saved to your account",
  statusSaving: "Saving…",
  statusCloudNotSaved: "Not saved yet. Check your internet connection. We'll keep trying.",
  statusLocked: "Submitted. Your teacher can see it now. You can edit again if your teacher sends it back.",
  statusViewing: (name) => `Reading ${name}'s essay`,
  statusDemo: "Sample essay",
  statusDemoNote: "changes stay on this page and are not saved",
  announceCloudSaveFailed: "Not saved. Check your internet connection.",

  // Assignment card and requirements
  assignmentHeading: "Assignment",
  assignmentBy: (name) => `From ${name}`,
  teacherNoteHeading: "Note from your teacher",
  requirementLabel: (r) => {
    const unit = r.id === "words" ? "words" : "paragraphs";
    const goal = r.min != null && r.max != null ? (r.min === r.max ? `${r.min}` : `${r.min} to ${r.max}`)
      : r.min != null ? `at least ${r.min}` : `at most ${r.max}`;
    return `${r.count} ${unit} (goal: ${goal})`;
  },
  coachRequirement: (r) => r.id === "words"
    ? (r.state === "under" ? "Your essay is shorter than the goal. Add another piece of evidence or explain your evidence more." : "Your essay is longer than the goal. Look for sentences that say the same thing twice.")
    : (r.state === "under" ? "Add another paragraph to reach the goal. Use the Add paragraph button between paragraphs." : "You have more paragraphs than the goal. Try combining two paragraphs about the same idea."),
  essayStatus: (status, when) => status === "submitted" ? `Submitted${when ? " " + when : ""}.`
    : status === "returned" ? "Sent back for revision. Make your changes, then submit again."
    : "Draft. Submit it when you're done.",

  // Submit and return
  submit: "Submit",
  submitTitle: "Submit this essay?",
  submitReady: "Your teacher will see it. You can't change it after you submit unless your teacher sends it back.",
  submitNotReady: "Your essay doesn't meet every goal yet:",
  submitIssueBlanks: (n) => `${n} blank${n === 1 ? " is" : "s are"} still empty.`,
  submitConfirm: "Submit essay",
  announceSubmitted: "Essay submitted.",
  returnEssay: "Send back for revision",
  returnTitle: "Send this essay back?",
  returnBody: "The student can edit it again and resubmit. Your note shows next to their essay.",
  returnNoteLabel: "Note to the student (optional)",
  returnConfirm: "Send back",
  cancel: "Cancel",

  // Accounts and screens
  signOut: "Sign out",
  signIn: "Sign in",
  signUp: "Create account",
  tryIt: "Try it without an account",
  tagline: "Snap sentence starters together into an essay, then make it your own.",
  welcomeTeacher: "Teachers: create an assignment, share its code, and see every student's essay as they write.",
  welcomeStudent: "Students: join your class's assignment with the code your teacher gives you.",
  welcomeTry: "Trying it out saves only in this browser. Nothing is sent anywhere.",
  email: "Email",
  password: "Password",
  passwordHint: "At least 8 characters.",
  yourName: "Your name (what your teacher will see)",
  iAm: "I am a…",
  roleStudent: "Student",
  roleTeacher: "Teacher",
  joinSignUp: "Create an account to join your teacher's assignment. Already have one? Sign in below.",
  haveAccount: "Already have an account? Sign in",
  needAccount: "New here? Create an account",
  working: "Working…",
  errors: {
    INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. Check them and try again.",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There's already an account with that email. Sign in instead.",
    PASSWORD_TOO_SHORT: "Use a password with at least 8 characters.",
    network: "Can't reach the server. Check your internet connection and try again.",
    no_such_code: "No assignment has that code. Check it with your teacher.",
    not_returnable: "That essay can't be sent back right now.",
    offline: "Sign-in isn't set up on this site. Use Try it instead.",
    generic: "Something went wrong. Try again."
  },
  finishProfile: "One more step",
  finishProfileBody: "Tell us who you are so we can show you the right page.",
  continue: "Continue",

  // Student home
  myAssignments: "My assignments",
  myPractice: "Practice essays",
  joinHeading: "Join an assignment",
  joinLabel: "Code from your teacher",
  joinButton: "Join",
  joined: (title) => `You joined "${title}".`,
  noAssignmentsStudent: "No assignments yet. Ask your teacher for a code.",
  noPractice: "No practice essays yet.",
  newPractice: "New practice essay",
  start: "Start writing",
  continueWriting: "Keep writing",
  view: "View",
  untitled: "Untitled essay",
  dueOn: (d) => `Due ${d}`,
  goalWords: (min, max) => `${goalRange(min, max)} words`,
  goalParagraphs: (min, max) => `${goalRange(min, max)} paragraphs`,
  statusName: { draft: "Draft", submitted: "Submitted", returned: "Sent back", none: "Not started" },
  deleteEssay: "Delete",
  confirmDeleteEssay: "Delete this practice essay? You can't undo this.",

  // Teacher home
  teacherHome: "My assignments",
  newAssignment: "New assignment",
  editAssignment: "Edit assignment",
  assignmentTitle: "Title",
  assignmentInstructions: "Instructions for students",
  wordGoal: "Word count goal",
  paragraphGoal: "Paragraph goal",
  minLabel: "At least",
  maxLabel: "At most",
  allowFree: "Let students turn blocks into their own words",
  dueDate: "Due date (optional)",
  save: "Save",
  create: "Create assignment",
  noAssignmentsTeacher: "No assignments yet. Create one, then share its code with your class.",
  joinCodeIs: "Join code",
  shareLink: "Link for students",
  copyLink: "Copy link",
  linkCopied: "Link copied.",
  studentsCount: (n) => `${n} student${n === 1 ? "" : "s"}`,
  roster: "Students",
  rosterEmpty: "No students yet. Share the code so they can join.",
  rosterCols: ["Student", "Status", "Words", "Paragraphs", "Last change", "Goals"],
  viewEssayOf: (name) => `View ${name}'s essay`,

  // Sample class (#/demo): made-up students, nothing saved
  demoOpen: "See a sample class",
  demoOpenHint: "Look around as a teacher, no account needed.",
  demoBannerTitle: "Sample class.",
  demoBannerText: "These students and essays are made up. Look around, open essays, send one back: nothing here is saved, and a reload starts fresh.",
  demoSignUp: "Make your own class",
  demoFrom: (teacher) => `Assignment by ${teacher}`,
  demoCodeNote: "Students join a real assignment with its code or a share link. This sample code doesn't work.",
  demoBack: "Back to the sample class",
  demoStudentTitle: "See what students see",
  demoStudentText: (name) => `${name}'s essay was sent back for revision. Open it as ${name} to see the teacher's note, the goals checked live, and the stem blocks. Try "Write freely" on a paragraph, then "Back to blocks".`,
  demoStudentOpen: (name) => `Open ${name}'s essay as ${name}`,
  demoStudentNotice: (name) => `You're seeing ${name}'s sample essay as ${name} sees it. Edit anything; nothing is saved.`,
  demoTeacherNotice: "Sample class: you're reading this essay as the teacher. Submitted essays can be sent back with a note.",
  meetsGoals: "Meets goals",
  missesGoals: "Misses a goal",
  deleteAssignment: "Delete assignment",
  confirmDeleteAssignment: "Delete this assignment? Students' essays stay in their accounts, but you won't see them anymore.",
  backToAssignments: "My assignments",
  backToAssignment: "Back to assignment",
  backToHome: "My essays",
  backToWelcome: "Home",
  defaultsNote: "Suggested from 11,000 middle school essays: about 300 words in 5 paragraphs (250 for grade 6, 350 for grade 8).",
  notFound: "That page doesn't exist, or you don't have access to it.",
  loading: "Loading…"
};
