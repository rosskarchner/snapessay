# Demo video script (target: 2:30, limit 3:00)

| Time | On screen | Say |
| --- | --- | --- |
| 0:00–0:20 | Blank Google Doc, cursor blinking | "A seventh grader is asked to write an informational essay. For a lot of kids, especially multilingual learners and students with IEPs, this blank page is where it stops." |
| 0:20–0:35 | Open https://wordblocks.karchner.com | "Stem Blocks gives them sentence stems, the scaffold teachers already hand out on paper, as blocks they can snap into an essay. No account, no sign-in." |
| 0:35–1:25 | Drag "According to {source}…" into the Body; fill blanks; add an intro and conclusion stem; show the live preview cleaning up capitalization and punctuation; checklist items turning green; word count | Narrate each step. Show keyboard placement once (Tab, Enter) and the touch layout at a narrow width. |
| 1:25–1:45 | Close the tab, reopen; essay is still there. Click Reset → "Delete this essay?" dialog | "It saves itself in this browser and nowhere else. On a shared Chromebook, Reset deletes it." |
| 1:45–2:05 | DevTools: Network panel showing only the page load; Application panel showing one localStorage key | "That's the whole privacy story: no requests after load, one storage key. No student data ever leaves the device, so there's nothing for a school to review." |
| 2:05–2:30 | Terminal: `aws amplifygen3 deploy -e production` output (tests + privacy build check passing), `domain add` detecting Route 53; `amplify.jsonc` | "It's hosted on AWS Amplify Gen 3. Every deploy runs the tests and a build check that fails on any network call, so the privacy promise is enforced by the pipeline. Running it costs about fifty cents a month." |
| 2:30 | URL + GitHub link | "wordblocks.karchner.com. Thanks!" |
