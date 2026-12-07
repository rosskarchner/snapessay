# Contest submission checklist

| Requirement | Status |
| --- | --- |
| Agent Toolkit proof | Done: [agent-toolkit-proof.md](agent-toolkit-proof.md) (add a screenshot of `aws agent-toolkit list-installed-skills` if the form wants an image) |
| Amplify deployment, free tier | Done: Amplify Gen 3 app `wordblocks` (us-east-1), Basic plan: static site + backend (Postgres with row level security, email/password sign-in). The free plan pauses a backend unused for 7 days; check `aws amplifygen3 app get --app wordblocks` before judging and run `aws amplifygen3 backend resume` if it says PAUSED |
| Live app | Done: https://wordblocks.karchner.com (also https://wordblocks.amplify.app) |
| GitHub repo + README | Done: https://github.com/rosskarchner/wordblocks |
| Demo video (< 3 min) | Needs a re-record: [demo.mp4](demo.mp4) (1:28, captioned) shows only the original Try-it editor, not accounts, assignments, the roster or free writing. `scripts/record-demo.js` still assumes Try-it at `/`. Upload it (YouTube or directly) for the submission link. Optional narrated version: [demo-video-script.md](demo-video-script.md) |
| Article (500+ words) | Written: [../ARTICLE.md](../ARTICLE.md) (about 930 words, updated for accounts and assignments); personalize, then post on Builder Center |
| Category tag | Use **#social-good** on the Builder Center post |
| Original work | First publication of this app |
