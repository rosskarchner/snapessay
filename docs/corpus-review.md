# Corpus review: does the stem library need expanding?

**Recommendation: yes, expand it, but only in specific places.** Add an "Other Side" (counterclaim and rebuttal) category, add position/thesis and lead stems to Hook & Intro, add numeric and first-hand evidence stems, and add cause/effect and compare/contrast stems to Explain It and Transitions. Keep the existing stems: the ones students rarely write on their own are informational or research moves, and teaching those moves is the reason the stems exist. The proposed block (30 stems plus 1 category) is at the end of this file.

## Corpus and method

- **Corpus:** PERSUADE 2.0 (Crossley et al., 2024, *Assessing Writing* 61; CC BY 4.0), from github.com/scrosseye/persuade_corpus_2.0. Both CSVs were downloaded: the train set and the password-protected test set. Every argumentative span is labeled Lead, Position, Claim, Counterclaim, Rebuttal, Evidence or Concluding Statement. Only 5.3% of words are unannotated.
- **Sample:** grades 6-8 only. **n = 11,001 essays** (115,000 labeled spans).
  - Grade 6: 1,372 essays, all text-dependent ("A Cowboy Who Rode the Waves").
  - Grade 8: 9,629 essays, 8,046 independent (5 prompts, such as cell phones at school and community service) and 1,583 text-dependent ("The Face on Mars").
  - **The corpus has no grade 7 essays.** Grade 7 figures below are interpolated.
- **Method:**
  - Spans were lowercased and stripped of punctuation, and their first 2-4 words were counted.
  - Regular expressions measured how often each existing stem's fixed wording, and each candidate "move", appears anywhere in an essay.
  - Paragraphs are non-empty lines.
  - The raw corpus stays in scratch space and is not copied into this repo.
- **Caveat:** these are argumentative essays written on demand. Stem Blocks targets informational essays. That means the corpus shows what students do naturally in argument, which is the gap teacher-made argumentative assignments will expose. It does not show what an informational essay should contain.

## Findings

### 1. How often each element appears, and how it opens

| Element | % essays with it | Mean per essay | Most common openers (% of spans) |
|---|---|---|---|
| Position | 98.8 | 0.99 | "i think that" 8.0, "i believe that" 4.7, "i agree with" 2.1, "in my opinion" 1.1 |
| Claim | 96.4 | 3.01 | diffuse: "if you" 2.3, "another reason" 1.4, "first of all" 0.3 |
| Evidence | 99.6 | 2.82 | "for example" 2.8 ("for example if" 0.8), "if you" 2.4, "if a student" 0.4 |
| Concluding Statement | 82.3 | 0.83 | "in conclusion" 7.1, "that/this is why" 2.3, "i hope you" 1.0, "all in all" 0.8, "as you can see" 0.7 |
| Lead | 49.1 | 0.49 | "have you ever" 8.4, "do you think" 1.3, "i have heard" 1.1, "did you know" 0.8 |
| Counterclaim | 24.6 | 0.30 | "some people" 5.9, "i know (that)" 3.4, "i understand" 2.0, "on the other hand" 1.7, "even though" 1.5 |
| Rebuttal | 20.2 | 0.24 | "but ..." 37.7 (for example "but i think", "but if you", "but in reality"), "however" 4.4 |

Most elements open in many different ways. Even the most common Claim or Evidence opener covers under 3% of spans. The exceptions are formulaic openers:

- Leads with "have you ever"
- Positions with "I think/believe"
- Conclusions with "in conclusion"
- Counterclaims with "some people"
- Rebuttals with "but"

Those are the places where stems match how students already write.

### 2. Frequent student moves that have no stem

| Move | Evidence from the corpus | Current coverage |
|---|---|---|
| **Counterclaim + rebuttal** | 25% of essays (42% in grade 8 text-dependent). 17.7% of essays with a counterclaim never rebut it. Openers: "some people might/think" 13% of counterclaims, "I know/understand" 6.7% | Only `tr-otherhand`, `tr-however`, `intro-although` |
| **Position / thesis** ("I think/believe X because...") | 98.8% of essays; "I think/believe" in 51% of essays | None. `intro-explain` is informational |
| **Reason-style claims** ("One reason...") | "another/one/first reason" opens 2.7% of claims; "first/also/finally" 4.7% | `main-another` only |
| **Question lead** | "have you ever" opens 8.4% of leads; a question appears in 13.3% of essay openings | `intro-wondered` (0.8% of leads) is too narrow |
| **Personal-anecdote lead or evidence** | 31.9% of independent evidence spans use first person; "when I / my friend / in my experience" appears in 7.8% of evidence spans | None. Every evidence stem requires a published source |
| **Numerical evidence** | 28.5% of text-dependent evidence spans contain digits; 24.1% of essays contain a number | `ev-survey` and `ev-reports` mention numbers, but students almost never use their wording |
| **Hypothetical ("for example, if a student...")** | 13.8% of evidence spans; 10.7% of essays | None |
| **Paragraph citation** (text-dependent) | "paragraph N" appears in 7.0% of essays; quotation marks in 49.8% | None |
| **Cause/effect** ("because of this", "this leads to", "therefore") | 21.3% of essays | `tr-result` (1.1%) |
| **Compare/contrast** ("unlike", "just like", "instead of") | 17.1% of essays | `tr-similarly` (0.1%) |
| **Call-to-action / "that's why" ending** | 14.4% of concluding statements contain "you/we should"; 5.6% contain "that/this is why"; 6.5% contain "I hope" | None |

### Existing stems students almost never write unprompted

The table gives the share of essays that contain each stem's fixed wording anywhere.

| Usage | Stems |
|---|---|
| Common (over 5%) | `ev-example` 17.5, `co-conclusion` 16.0, `main-another` 10.3, `tr-however` 8.5 |
| Occasional (1-5%) | `main-first`, `co-overall`, `co-intheend`, `ev-quote`, `tr-forinstance`, `tr-next`, `tr-otherhand`, `intro-imagine`, `tr-addition`, `ev-according`, `tr-furthermore`, `co-nexttime`, `ex-means`, `ev-research`, `ex-shows`, `tr-result`, `intro-wondered` |
| Rare (under 1%) | `ev-survey` 0.9 (excluding "Surveyor" in the Mars prompt), `intro-important`, `main-mostimp`, `intro-didyouknow`, `ex-proves`, `ex-words`, `co-sumup`, `co-nowyouknow`, `ev-text`, `intro-explain`, `intro-heardof`, `ex-because`, `intro-realize`, `intro-although`, `ev-website`, `tr-similarly` |
| Never (0.0%) | `main-onething`, `main-feature`, `main-scientists`, `main-affects`, `main-works`, `ev-reports`, `ex-connects`, `ex-mattersto`, `co-matters` |

The "never" group is almost entirely informational or explanatory moves (how a topic works, its features, what experts say). These essays are opinion essays, so that result is expected. It is not a reason to cut those stems. The more useful signal is what students do instead of the "Explain It" stems: instead of "this shows/means/proves" (each about 1%), they write "because" (27% of evidence spans) and "if... then" hypotheticals. Stems in those shapes will feel natural to students.

### 3. Essay length by grade

| Group | n | Words p10 / p25 / **median** / p75 / p90 | Paragraphs p25 / **median** / p75 |
|---|---|---|---|
| Grade 6, text-dependent | 1,372 | 180 / 213 / **265** / 341 / 422 | 3 / **5** / 6 |
| Grade 8, independent | 8,046 | 195 / 251 / **341** / 471 / 615 | 4 / **5** / 7 |
| Grade 8, text-dependent | 1,583 | 189 / 231 / **310** / 412 / 512 | 3 / **5** / 5 |

Length tracks score strongly. Among grade 8 independent essays, the median length is 300 words at score 3, 438 at score 4 and 615 at score 5. Grade 6 shows the same pattern: 305 words at score 3 and 406 at score 4. Paragraph count levels off at 5 from score 3 upward. Only 4.2% of essays are a single paragraph.

**Suggested defaults for teacher targets:**

| Grade | Words | Paragraphs |
|---|---|---|
| 6 | 250 | 5 |
| 7 | 300 (interpolated) | 5 |
| 8 | 350 | 5 |

These are close to the medians, so about half of students reach them without help, and a stem-supported essay should get there. For a stretch target, use 400 words, which is roughly the score-4 median. Allow a range of 3-7 paragraphs.

### 4. Weaknesses the checklist could catch

| Weakness | Rate | Mean holistic score (with / without) | Checklist idea |
|---|---|---|---|
| No concluding statement | 17.7% (24.9% in grade 6) | 3.32 / 2.39 | Already checked. Keep it. |
| No lead/hook | 50.9% | 3.51 / 2.81 | Already checked ("Hook and thesis"). Consider separate hook and thesis items, because the thesis is nearly universal and the hook is not. |
| Only 1 evidence span | 12.0% | 2.04 at 1, 2.74 at 2, 3.51 at 3+ | Let teachers set a minimum number of evidence blocks (default 2, or 3 for grade 8). |
| Evidence never attributed to the text (text-dependent essays) | 28.8% of essays; only 49.6% of evidence spans name or quote the source | n/a | The existing "needs source" alert covers this. Keep the source blank required. |
| Counterclaim with no rebuttal | 17.7% of counterclaim essays | n/a | When an Other Side block is used, prompt for a response block. |
| Every element present (lead, position, claim, evidence, conclusion) | Only 42.5% | n/a | The checklist itself is the fix. |

The with/without score gaps are correlations, partly driven by essay length. They are not causal effects.

## Recommendation

1. **Add an "Other Side" category (`counter`)** for argumentative assignments. Counterclaims appear in a quarter of essays, unprompted, and almost one in five has no rebuttal. Students already reach for "some people might say" and "but in reality", so stems would mainly structure the step they skip: the response. This needs a new shape (proposed: `pentagon`, flagged below) and a color in `styles.css`. Leave `check` off until checklist items can be turned on per assignment. Otherwise informational essays would show an item they can never complete.
2. **Hook & Intro:** add position/thesis stems and three lead types (a general "have you ever" question, a story, and a statistic).
3. **Evidence:** add numeric, paragraph-citation, interview and personal-experience stems. All keep a `source` blank so the checklist's source check still works. For the two first-hand stems, the "source" is the person asked or the moment it happened. Teachers who want published sources only can leave those two out.
4. **Explain It and Transitions:** add if/then and "this leads to" stems (cause/effect) and unlike / just like / instead of stems (compare/contrast).
5. **Conclusion:** add "that is why", "all in all", call-to-action and "I hope" stems. These are the endings students already write.
6. **Do not remove anything.** Rarely used stems are informational on purpose, and ids must stay stable anyway.

This brings the library from 46 to 76 stems, with 7-13 stems per category.

## Proposed stems (paste-ready)

All ids are unique against the current `stems.js`. Categories are valid. Each evidence stem's `source` names one of its own blanks. This was checked with a Node script.

```js
// Add to STEM_CATEGORIES, after "transitions".
// FLAG: "pentagon" is a NEW shape. app.js ICONS needs an entry, e.g.
//   pentagon: '<path d="M12 2l10 7.3-3.8 11.7H5.8L2 9.3z"/>',
// and styles.css needs a .cat-counter { --c: ...; --c-dark: ...; --on: ...; } rule.
// "check" is left out on purpose (see Recommendation 1); add check: "Other side" when
// checklist items can be turned on per assignment.
{ id: "counter", label: "Other Side", shape: "pentagon",
  about: "Show you know what the other side thinks, then explain why your side is stronger." },
```

```js
  // Other Side (new category; for argumentative assignments)
  { id: "cn-somesay",      category: "counter", grades: "6-8", text: "Some people might say that {the other side's idea}." },
  { id: "cn-understand",   category: "counter", grades: "6-8", text: "I understand that {the other side's point}, but {your response}." },
  { id: "cn-although",     category: "counter", grades: "7-8", text: "Although {the other side's point}, {why your side is still stronger}." },
  { id: "cn-worry",        category: "counter", grades: "6-8", text: "{who disagrees} may worry that {their concern}." },
  { id: "cn-butreality",   category: "counter", grades: "6-8", text: "But in reality, {what is actually true}." },
  { id: "cn-notwhole",     category: "counter", grades: "7-8", text: "However, this is not the whole story because {your reason}." },
  { id: "cn-evenif",       category: "counter", grades: "7-8", text: "Even if {the other side's point}, {why your position still holds}." },

  // Hook & Intro: position statements and the lead types students actually use
  { id: "intro-believe",   category: "intro", grades: "6-8", text: "I believe that {your position} because {your main reason}." },
  { id: "intro-should",    category: "intro", grades: "6-8", text: "{who} should {what they should do} because {your main reason}." },
  { id: "intro-haveyouever",category: "intro", grades: "6-8", text: "Have you ever {an experience your reader may have had}?" },
  { id: "intro-story",     category: "intro", grades: "6-8", text: "When I was {age or time}, {a short story about the topic}." },
  { id: "intro-number",    category: "intro", grades: "7-8", text: "{number or percent} of {group} {surprising fact}." },

  // Main Ideas: reason-style claims
  { id: "main-onereason",  category: "main", grades: "6-8", text: "One reason {your position} is that {reason}." },
  { id: "main-alsohelps",  category: "main", grades: "6-8", text: "{topic} also helps {who} by {how it helps}." },

  // Evidence (each has a "source" blank)
  { id: "ev-number",       category: "evidence", grades: "6-8", source: "source name", text: "According to {source name}, {number or percent} {fact}." },
  { id: "ev-paragraph",    category: "evidence", grades: "6-8", source: "source name", text: "In paragraph {paragraph number} of {source name}, {evidence}." },
  { id: "ev-asked",        category: "evidence", grades: "6-8", source: "person I asked", text: "When I asked {person I asked}, they said {what they said}." },
  { id: "ev-myexperience", category: "evidence", grades: "6-8", source: "when it happened", text: "In my own experience, {when it happened}, {what happened}." },

  // Explain It: cause and effect, and "what if"
  { id: "ex-ifthen",       category: "explain", grades: "6-8", text: "If {situation}, then {what would happen}." },
  { id: "ex-leadsto",      category: "explain", grades: "7-8", text: "This leads to {effect}, which {why it matters}." },
  { id: "ex-without",      category: "explain", grades: "6-8", text: "Without {thing}, {what would go wrong}." },

  // Transitions: cause/effect and compare/contrast
  { id: "tr-becauseofthis",category: "transitions", grades: "6-8", text: "Because of this, {effect}." },
  { id: "tr-therefore",    category: "transitions", grades: "7-8", text: "Therefore, {what follows}." },
  { id: "tr-unlike",       category: "transitions", grades: "7-8", text: "Unlike {other thing}, {how this is different}." },
  { id: "tr-justlike",     category: "transitions", grades: "6-8", text: "Just like {other thing}, {how this is the same}." },
  { id: "tr-instead",      category: "transitions", grades: "6-8", text: "Instead of {one choice}, {a better choice}." },

  // Conclusion: restate the position and call to action
  { id: "co-thatswhy",     category: "conclusion", grades: "6-8", text: "That is why I believe {your position}." },
  { id: "co-allinall",     category: "conclusion", grades: "6-8", text: "All in all, {restate your main point}." },
  { id: "co-youshould",    category: "conclusion", grades: "6-8", text: "So if you {situation}, you should {action}." },
  { id: "co-hope",         category: "conclusion", grades: "6-8", text: "I hope {what you want your reader to do or believe}." },
```

Notes for whoever applies this:

- The stems can go anywhere in `STEMS`, but grouping each one with its category keeps the file readable.
- Stems with an opinion ("I believe", "you should") suit argumentative assignments only. If assignments can filter stems by type later, tag `intro-believe`, `intro-should`, `main-onereason`, `co-thatswhy`, `co-youshould` and all `cn-*` stems as argumentative.
