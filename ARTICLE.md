# Stem Blocks: sentence-stem essays for middle school, with the database doing the gatekeeping

*Built for the AWS Amplify your Ideas Competition. Category: **#social-good** (education).*

- **Live app:** https://wordblocks.karchner.com (no account needed: click **See a sample class**, or **Try it without an account**)
- **Code:** https://github.com/rosskarchner/wordblocks (MIT license)
- **Demo video:** VIDEO_URL_HERE

## Overview

Stem Blocks is an essay builder for students in grades 6 to 8. On the left is a palette of sentence stems: "According to {source}, {evidence}." "Some people argue that {opposing view}." "This matters because {reason}." Students drag those stems into an introduction, body paragraphs and a conclusion, then fill in the blanks. They can also tap or use the keyboard to place them. A live preview turns the blocks into a real essay: it fixes capitalization and punctuation, counts words, and ticks off a checklist (claim, evidence, explanation, conclusion).

Teachers create an assignment with a word goal and a paragraph goal and share a six-letter code. Students join with the code, and the goals appear in their editor and are checked off as they write. When a student submits, the essay locks. The teacher sees the whole class on a roster (status, word count, paragraph count, whether the essay meets the goals), reads each essay, and can send it back with a note.

When a student is ready to drop the scaffold, **Write freely** turns a paragraph's blocks into plain text they can rewrite in their own words. **Back to blocks** brings back exactly the blocks they had, so trying free writing never costs them their work.

Anyone can also try it without an account. That mode keeps the essay in the browser, and it never leaves the device. There's also a **sample class** one click from the home page: six made-up students with essays in different states, so you can see the teacher's roster, read essays, send one back, and then open it as the student, all without signing up.

## Why it matters

Sentence stems are one of the most common supports teachers use for students who stall in front of a blank page, especially multilingual learners and students with IEPs. Usually they're photocopied handouts that don't connect to the writing. Stem Blocks makes them something students build with, and then lets them take the training wheels off one paragraph at a time.

I didn't want to guess at what middle schoolers actually write, so I had my coding agent analyze the PERSUADE 2.0 corpus: 11,001 argumentative essays by students in grades 6–8. It found that the median essay is about 300 words in 4 or 5 paragraphs. It also found that the moves that separate stronger essays (naming a counterargument, explaining cause and effect, comparing two sides) were missing from my stem library. That analysis added an "Other Side" category, 30 new stems, and the default goals a teacher sees when creating an assignment.

## The "aha" moment

The first version of this app had no backend at all, because I didn't want to store student writing. When I added accounts, I expected to write an API server to decide who can see what. The aha moment was that, with Amplify Gen 3, I didn't need one.

A Gen 3 backend is a managed Postgres database with sign-in and a Data API in front of it. The access rules live in the database as row level security policies, in a single SQL migration that ships with the app:

- Students can read and write only their own essays.
- Teachers can read essays written for their own assignments, but can't change a word of them.
- A submitted essay is locked until the teacher sends it back.

Joining by code and sending an essay back are two small SQL functions. The browser talks straight to the Data API, and the database refuses anything the policies don't allow. A 28-check script signs in as a teacher and two students and tries to break each rule.

The privacy guardrails from the first version still hold. Only one module may make network calls, and the build fails otherwise. The page's Content-Security-Policy allows exactly one destination, the app's own backend. The build fills in that address from the environment Amplify provides.

## A tip that helped

Install the Amplify skill in the AWS Agent Toolkit before you start (`aws agent-toolkit add-skill --skill-name aws-amplify`). With it, my coding agent knew the Gen 3 workflow. That included `aws amplifygen3 local run`, which starts the same Postgres and sign-in stack in Docker on my laptop, so the policies and an end-to-end browser test ran locally before anything was deployed. Deploying to a preview environment and rerunning both tests there took one command each. Because my domain was already in Route 53, `domain add` created the DNS records and the certificate on its own.

## What I learned, and what I'd do differently

- **Put the rules where they can't be skipped.** Row level security means a bug in my front end can't leak one student's essay to another. The test script checks the rules as real users, not by reading the SQL.
- **Test the build where it actually runs.** Amplify runs `npm test && npm run build` on every deploy, so a broken stem list or a stray network call never reaches students.
- **Data beat my intuition.** I would have set the default goals too high and missed counterclaims entirely without the corpus review.
- **Next time:** I'd add class rosters that last across assignments, teacher verification (right now anyone can sign up as a teacher, but they only see students who join their codes), and teacher-published stem sets. I'd also run the accessibility and real-device passes (axe, VoiceOver, ChromeVox, a school Chromebook) earlier.

## What it costs to run

Nearly nothing. It runs on Amplify Gen 3's free Basic plan. The site is static and the backend has no servers for me to run. (The one catch: on the free plan, a backend nobody uses for a week is paused until I resume it.) Each visit downloads about 150 KB. The only fixed cost is the Route 53 hosted zone for my domain, $0.50 a month, which I already pay for other subdomains.
