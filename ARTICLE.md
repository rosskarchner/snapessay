# Stem Blocks: an essay builder that never collects a word of student writing

*Draft for the AWS Amplify contest. Category: #social-good. Live at https://wordblocks.karchner.com.*

## Overview

Stem Blocks is a browser-based essay builder for students in grades 6 to 8. On the left is a palette of sentence stems: "According to {source}, {evidence}." "This matters because {reason}." Students drag (or tap, or use the keyboard to place) those stems into an introduction, body, and conclusion, then fill in the blanks. A live preview on the right turns the blocks into a real essay, fixes capitalization and punctuation, counts words, and ticks off a checklist (claim, evidence, explanation, conclusion). When they're done they can copy, download, or print the essay, or have it read aloud.

The essay saves itself as the student types, in that browser's local storage. Nothing is uploaded. There's no account, no backend, no analytics, and no cookies. The whole app is five static files, about 100 KB, hosted on AWS Amplify Gen 3.

## Why it matters

Sentence stems are one of the most common supports teachers use for students who stall in front of a blank page, especially multilingual learners and students with IEPs. Usually they're photocopied handouts. The digital tools that do something similar tend to need student logins and store student writing on a vendor's server. For a school, that means a data privacy agreement, a review, and often a "no" before any kid ever sees it.

Stem Blocks takes the opposite approach. If no student data ever leaves the device, there's nothing to review. A teacher can share a link, and a student on a school Chromebook can start writing in seconds. The privacy promise isn't just a policy. A Content-Security-Policy blocks every outbound connection, and the build fails if any code adds a network call or touches storage outside one small module.

## The "aha" moment

I started out expecting the AWS part of this build to be the hard part. The aha moment was realizing that the app's strictest requirement, *no server, no data collection*, is also what makes it easy to run on Amplify. Amplify Gen 3 deploys it as a static site. The build step I put in `amplify.jsonc` is `npm test && npm run build`, and `build.js` is the script that refuses to ship a network call. So every deploy, whether it comes from my laptop or from a push, runs the privacy check on AWS's build servers before anything goes live. The hosting pipeline is part of how the privacy promise is enforced.

## A tip that helped

Install the Amplify skill in the AWS Agent Toolkit before you start (`aws agent-toolkit add-skill --skill-name aws-amplify`). With it, my coding agent knew the Gen 3 commands (`aws amplifygen3 deploy`, `domain add`, `domain verify --watch`). Because my domain's hosted zone was already in Route 53, `domain add` detected it, created the DNS records, and provisioned the certificate on its own. I didn't touch DNS by hand.

## What I learned, and what I'd do differently

- **Constraints are features.** Writing "the app makes no network requests" into the spec, then enforcing it in the build, made a lot of other decisions for me: no web fonts, no CDN scripts, no telemetry, and bundled stem data.
- **Test the build where it actually runs.** Amplify runs the same `npm test` my laptop does, so a broken stem list never reaches students.
- **Next time:** I'd plan for teachers earlier. Right now a teacher customizes stems by editing `stems.js`. A natural next step on Amplify is an optional teacher area (Amplify Gen 3's managed Postgres and sign-in) where teachers publish stem sets that students load by code. Student essays would still stay on the device.
- I'd also run the accessibility and real-device passes (axe, VoiceOver, ChromeVox, a real school Chromebook) before calling it done, not after.

## What it costs to run

Nearly nothing. The app is static, so there's no compute, database, or function cost. It runs on Amplify's free Basic plan. Each visit downloads about 100 KB. The only fixed cost is the Route 53 hosted zone for my domain, $0.50 a month, which I already pay for other subdomains. A school could host the same five files on its own website for free.
