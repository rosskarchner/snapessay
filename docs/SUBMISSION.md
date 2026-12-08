# Contest submission checklist

| Requirement | Status |
| --- | --- |
| Agent Toolkit proof | Done: [agent-toolkit-proof.md](agent-toolkit-proof.md) (add a screenshot of `aws agent-toolkit list-installed-skills` if the form wants an image) |
| Amplify deployment, free tier | Done: Amplify Gen 3 app `wordblocks` (us-east-1), Basic plan: static site + backend (Postgres with row level security, email/password sign-in). The free plan pauses a backend unused for 7 days; check `aws amplifygen3 app get --app wordblocks` before judging and run `aws amplifygen3 backend resume` if it says PAUSED |
| Live app | Done: https://wordblocks.karchner.com (also https://wordblocks.amplify.app) |
| GitHub repo + README | Done: https://github.com/rosskarchner/wordblocks (public, MIT license) |
| Demo video (< 3 min) | Needs a re-record, with a **spoken** mention of the AWS Amplify your Ideas Competition, uploaded publicly to YouTube or Vimeo, with `#AWSAmplifyCompetition` at the start of the description, and no third-party trademarks or music: [demo.mp4](demo.mp4) (1:28, captioned) shows only the original Try-it editor, not accounts, assignments, the roster or free writing. `scripts/record-demo.js` records only Try it (at `/#/try`). Optional narrated version: [demo-video-script.md](demo-video-script.md) |
| Article (500+ words) | Written, with links to the live app and repo; put the video URL in place of `VIDEO_URL_HERE`: [../ARTICLE.md](../ARTICLE.md) (about 1,040 words); personalize, then post on Builder Center |
| Category tag | Use **#social-good** on the Builder Center post |
| Original work | First publication of this app |
| Judges can see everything without accounts | Done: **See a sample class** on the home page (`#/demo`) shows the teacher's roster and the student view |
