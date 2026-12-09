# SnapEssay

**Live app: https://snapessay.karchner.com**, built on AWS Amplify Gen 3.

Students snap sentence-stem blocks ("According to ___, ___.") into an essay,
then turn any paragraph into their own words when they're ready. Teachers create
assignments with word and paragraph goals, share a six-letter code, and see each
student's essay as it's written. Anyone can also **try it without an account**:
that mode keeps the essay in the browser, and it never leaves the device.

Category: **#social-good** (education). Contest materials:
[submission checklist](docs/SUBMISSION.md), [article draft](ARTICLE.md),
[demo video](docs/demo.mp4), [Agent Toolkit proof](docs/agent-toolkit-proof.md),
[stem library review](docs/corpus-review.md).

## Why it exists

Sentence stems are one of the most common supports teachers give middle
schoolers, multilingual learners, and students with IEPs who freeze in front of
a blank page. Usually they're photocopied handouts. SnapEssay makes them
something students can build with: drag a stem into a paragraph, fill in the
blanks, and watch a real essay appear in the preview, with a checklist (hook,
main idea, evidence with a source, explanation, conclusion) and a coach tip for
what to do next.

Scaffolds should come off as students grow. Any paragraph can be switched to
**free writing**: its blocks turn into plain text the student can rewrite in
their own words, and **Back to blocks** restores the blocks exactly as they were
(the app keeps them; it never tries to turn the text back into blocks). The
introduction and conclusion can't be removed; body paragraphs can.

## What it does

| Who | What |
| --- | --- |
| Student | Sign up (or follow a teacher's join link), join an assignment by code, write with blocks or in their own words, see the teacher's word and paragraph goals checked off live, submit. A submitted essay locks until the teacher sends it back with a note. Practice essays need no assignment. |
| Teacher | Create assignments (title, instructions, word goal, paragraph goal, due date, whether free writing is allowed), share the join code or link, watch a roster with each student's status, word count, paragraph count and whether they meet the goals, read any essay, and send it back for revision with a note. |
| Anyone | **See a sample class** (`#/demo`): a made-up class of six students with essays in different states. Read essays as the teacher, send one back, then open it as the student. It lives only in the page: no account, nothing saved, no server calls. |
| Anyone | **Try it** with no account: the original browser-only editor (`localStorage`, one key). |

The stem library has 76 stems in 7 categories. Thirty stems and the "Other Side"
(counterclaim) category came from an analysis of 11,001 grade 6–8 essays in the
PERSUADE 2.0 corpus. The same analysis set the default goals for new
assignments (250–400 words, 3–5 paragraphs). See
[docs/corpus-review.md](docs/corpus-review.md).

## How it's built on Amplify Gen 3

```
browser ── static site (dist/: 6 files) ───────────── Amplify Gen 3 hosting + managed firewall
   └── src/backend.js (only network code) ── HTTPS ── Amplify Gen 3 backend
                                                        ├─ email/password sign-in
                                                        └─ Postgres + Data API, row level security
```

- **One app, one config.** `amplify.jsonc` holds the build (`npm ci`,
  `npm test && npm run build`, publish `dist/`) and the backend's sign-in
  settings. `aws amplifygen3 deploy` builds the site, creates the backend, and
  applies `migrations/*.sql`.
- **The database decides who sees what.**
  [`migrations/…_classes_assignments_essays.sql`](migrations/) creates four
  tables (`profiles`, `assignments`, `enrollments`, `essays`). Each has row level
  security:
  - Students read and write only their own essays.
  - Teachers read the essays written for their own assignments, and the names of
    students who joined them. They can't edit a student's words.
  - Joining by code and sending an essay back go through two `SECURITY DEFINER`
    functions, so a student never needs to read the assignments table to join.
  - A submitted essay is read-only for its owner until the teacher returns it.
  - Signed-out visitors can read nothing.

  `scripts/check-backend.mjs` checks 28 of these rules as real users.
- **Privacy is still enforced in the build.** `build.js` fails if any
  hand-written file other than `src/backend.js` makes a network call, or if
  anything other than `src/storage.js` touches browser storage. The page's
  Content-Security-Policy allows connections to exactly one origin, the app's
  own backend, and `build.js` inserts that origin at build time from
  `AMPLIFY_BACKEND_URL`. There are no analytics, ads, third-party scripts, or
  fonts.
- **TLS and DNS are managed.** Amplify issues and renews the certificate for
  `snapessay.karchner.com` and created its Route 53 records itself. The app's
  first name was Stem Blocks: `wordblocks.karchner.com` redirects here (301), and
  GitHub redirects the old repository URL. The Amplify app is still named `wordblocks`.

**Cost to run:** the app fits Amplify Gen 3's free Basic plan (static hosting
plus one backend). Each visit loads about 150 KB compressed. On the free plan the
service pauses a backend nobody has used for 7 days; accounts stop working (Try
it still works) until `aws amplifygen3 backend resume`. The only fixed cost is the Route 53 hosted zone ($0.50/month,
shared with other subdomains of karchner.com).

## Develop

Needs Node 22+, Docker (for the local backend), Chrome for the browser tests, and
the AWS CLI with `aws amplifygen3`.

```
npm ci
aws amplifygen3 local run          # local Postgres + sign-in in Docker, then `npm run dev` (it prints the URL)
npm test                           # unit tests (store, compose, free writing, requirements, storage, build check)
npm run smoke                      # Try-it mode in headless Chrome (no backend)
AMPLIFY_BACKEND_URL=http://localhost:<port> AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1.local \
  CHECK_PASSWORD=$(openssl rand -base64 18) node scripts/check-backend.mjs   # row level security as real users
E2E_URL=http://localhost:<port>/ E2E_PASSWORD=$(openssl rand -base64 18) node test/e2e.js   # teacher + student flows
aws amplifygen3 deploy             # preview; `-e production` for the live site
```

`check-backend.mjs` and `e2e.js` create test users and print them as `test user:`.
Delete them afterwards with `aws amplifygen3 local backend user delete --email <email> --yes`.
Run them only against the local stack or a preview deployment.

| Source | Job |
| --- | --- |
| `src/storage.js` | The only code that touches browser storage (Try-it mode): load, validate, save, delete, watch other tabs; also the essay's saved format (`toDoc`) |
| `src/store.js` | Essay state, pure update functions (blocks and free-text paragraphs), undo/redo |
| `src/compose.js` | Stem parsing, preview/export text, word and paragraph counts, checklist, assignment goals |
| `src/app.js` | The editor: rendering, drag/touch/keyboard input, export, autosave to the browser or the account, read-only mode |
| `src/views.js` | Router and screens: welcome, sign-in, student and teacher homes, assignments, roster, submit and return, the sample class |
| `src/demo-class.js` | The sample class's made-up assignment, students and essays |
| `src/backend.js` | The only network code: the Amplify Gen 3 client SDK, bundled by esbuild |
| `src/stems.js`, `src/strings.js` | The stem library and every word on screen (edit or translate without code) |
| `migrations/` | The database schema, grants, row level security policies, and the two functions |

## Editing stems

Open `src/stems.js` in a text editor. Instructions are at the top of the file. Blanks
are written in braces: `"According to {source name}, {your evidence}."`. Don't
change or delete an `id` that students have used, because saved essays refer to
stems by id.

## Notes and choices

- Email verification is off, so students without access to their school inbox
  can still sign up. Teachers see the name each student signs up with.
- Anyone can sign up as a teacher. A teacher sees only the students who join
  their own assignments.
- Requirements are checked in the student's editor and on the teacher's roster.
  The server stores the counts the editor computes; the teacher can read the
  essay itself.
- Free writing works one paragraph at a time. The checklist keeps credit for the
  stem categories a paragraph used before it was converted. Leftover blanks like
  "[source name]" still count as blanks.
- Before using it with students under 13, a school should review it against its
  own COPPA/FERPA process. The app collects a name, an email address, and the
  essays. Nothing goes to third parties.

## Still needs a manual pass before release

- Screen readers by hand (NVDA, JAWS, VoiceOver, ChromeVox) and a braille display. axe now runs in the tests, and `node scripts/a11y-audit.js [url]` captures the Tab order and announcements; see [docs/accessibility-audit.md](docs/accessibility-audit.md) for findings and the fix list
- A real school Chromebook, Safari, and Firefox
- 200% zoom and print preview in a real browser
- Read aloud on a device that has on-device voices

## License

[MIT](LICENSE).
