/*
  Stem Blocks: the stem list
  ==========================
  Teachers can edit this file in any plain text editor.

  HOW A STEM WORKS
  - "text" is the sentence. Put each blank the student fills in inside curly
    braces, e.g. "According to {source name}, {your evidence}."
    The words in the braces become the blank's label.
  - "id" must be unique and must never change once students have used it,
    because saved essays point to stems by id. To retire a stem, keep it and
    move it to the end; deleting it makes saved essays that use it open blank.
  - "category" must be one of the ids in STEM_CATEGORIES below.
  - Evidence stems need "source": the label of the blank that names the source.
  - A category can have as many stems as you like; the list scrolls.
  - "about" is the short help line shown above a category's stems.
  - "grades" is optional and is a note for teachers only.

  Save the file, then reload the page.
*/

var STEM_CATEGORIES = [
  { id: "intro",       label: "Hook & Intro", shape: "circle",   check: "Hook and thesis",
    about: "Grab your reader, then say what your essay is about." },
  { id: "main",        label: "Main Ideas",   shape: "square",   check: "Main idea",
    about: "Share the big ideas you want your reader to learn." },
  { id: "evidence",    label: "Evidence",     shape: "triangle", check: "Evidence",
    about: "Prove your point with facts. Drag a block into your workspace." },
  { id: "explain",     label: "Explain It",   shape: "diamond",  check: "Explanation",
    about: "Tell your reader why the evidence matters." },
  { id: "transitions", label: "Transitions",  shape: "arrow",
    about: "Connect one idea to the next." },
  { id: "counter",     label: "Other Side",   shape: "pentagon",
    about: "Show you know what the other side thinks, then explain why your side is stronger." },
  { id: "conclusion",  label: "Conclusion",   shape: "hexagon",  check: "Conclusion",
    about: "Wrap up and remind your reader of your main point." }
];

var STEMS = [
  // Hook & Intro
  { id: "intro-realize",   category: "intro", grades: "6-8", text: "Many people don't realize that {surprising fact}." },
  { id: "intro-wondered",  category: "intro", grades: "6-8", text: "Have you ever wondered {question}?" },
  { id: "intro-imagine",   category: "intro", grades: "6-8", text: "Imagine {a scene that grabs attention}." },
  { id: "intro-didyouknow",category: "intro", grades: "6-8", text: "Did you know that {interesting fact}?" },
  { id: "intro-important", category: "intro", grades: "6-8", text: "{topic} is important because {reason}." },
  { id: "intro-explain",   category: "intro", grades: "6-8", text: "In this essay, I will explain {what you will explain}." },
  { id: "intro-although",  category: "intro", grades: "7-8", text: "Although many people think {common belief}, the truth is {your main point}." },
  { id: "intro-heardof",   category: "intro", grades: "6-8", text: "Most people have heard of {topic}, but few know {surprising detail}." },

  // Main Ideas
  { id: "main-onething",   category: "main", grades: "6-8", text: "One important thing to know about {topic} is {main idea}." },
  { id: "main-first",      category: "main", grades: "6-8", text: "First, {main idea}." },
  { id: "main-another",    category: "main", grades: "6-8", text: "Another reason {topic} matters is {main idea}." },
  { id: "main-feature",    category: "main", grades: "6-8", text: "A key feature of {topic} is {feature}." },
  { id: "main-mostimp",    category: "main", grades: "6-8", text: "The most important idea is {main idea}." },
  { id: "main-scientists", category: "main", grades: "7-8", text: "Experts agree that {main idea}." },
  { id: "main-affects",    category: "main", grades: "6-8", text: "One way {topic} affects people is {effect}." },
  { id: "main-works",      category: "main", grades: "6-8", text: "{topic} works by {how it works}." },

  // Evidence (each needs a "source" blank)
  { id: "ev-according",    category: "evidence", grades: "6-8", source: "source name", text: "According to {source name}, {your evidence}." },
  { id: "ev-quote",        category: "evidence", grades: "6-8", source: "source name", text: "As {source name} said, \"{quotation}.\"" },
  { id: "ev-research",     category: "evidence", grades: "6-8", source: "source name", text: "Research from {source name} shows that {finding}." },
  { id: "ev-example",      category: "evidence", grades: "6-8", source: "source name", text: "For example, {source name} describes {example}." },
  { id: "ev-reports",      category: "evidence", grades: "7-8", source: "source name", text: "{source name} reports that {fact or number}." },
  { id: "ev-text",         category: "evidence", grades: "6-8", source: "source name", text: "In {source name}, the author states that {evidence}." },
  { id: "ev-survey",       category: "evidence", grades: "7-8", source: "source name", text: "A survey by {source name} found that {result}." },
  { id: "ev-website",      category: "evidence", grades: "6-8", source: "source name", text: "The website {source name} explains that {fact}." },

  // Explain It
  { id: "ex-means",        category: "explain", grades: "6-8", text: "This means that {explanation}." },
  { id: "ex-shows",        category: "explain", grades: "6-8", text: "This shows {what the evidence proves}." },
  { id: "ex-because",      category: "explain", grades: "6-8", text: "This is important because {reason}." },
  { id: "ex-words",        category: "explain", grades: "6-8", text: "In other words, {say it another way}." },
  { id: "ex-connects",     category: "explain", grades: "7-8", text: "This connects to {main idea} because {reason}." },
  { id: "ex-proves",       category: "explain", grades: "6-8", text: "This proves that {what you can conclude}." },
  { id: "ex-mattersto",    category: "explain", grades: "6-8", text: "This matters to {who it affects} because {reason}." },

  // Transitions
  { id: "tr-addition",     category: "transitions", grades: "6-8", text: "In addition, {next idea}." },
  { id: "tr-however",      category: "transitions", grades: "6-8", text: "However, {different idea}." },
  { id: "tr-next",         category: "transitions", grades: "6-8", text: "Next, {next idea}." },
  { id: "tr-furthermore",  category: "transitions", grades: "7-8", text: "Furthermore, {more detail}." },
  { id: "tr-otherhand",    category: "transitions", grades: "7-8", text: "On the other hand, {other side}." },
  { id: "tr-result",       category: "transitions", grades: "6-8", text: "As a result, {effect}." },
  { id: "tr-forinstance",  category: "transitions", grades: "6-8", text: "For instance, {example}." },
  { id: "tr-similarly",    category: "transitions", grades: "7-8", text: "Similarly, {similar idea}." },

  // Conclusion
  { id: "co-conclusion",   category: "conclusion", grades: "6-8", text: "In conclusion, {restate your main point}." },
  { id: "co-overall",      category: "conclusion", grades: "6-8", text: "Overall, {topic} is {summary}." },
  { id: "co-nexttime",     category: "conclusion", grades: "6-8", text: "Next time you {everyday moment}, remember {key idea}." },
  { id: "co-sumup",        category: "conclusion", grades: "6-8", text: "To sum up, {main ideas}." },
  { id: "co-matters",      category: "conclusion", grades: "7-8", text: "Understanding {topic} matters because {reason}." },
  { id: "co-nowyouknow",   category: "conclusion", grades: "6-8", text: "Now you know that {key fact}." },
  { id: "co-intheend",     category: "conclusion", grades: "6-8", text: "In the end, {final thought}." },

  // ---- Added after reviewing 11,001 grade 6-8 essays (PERSUADE 2.0); see docs/corpus-review.md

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
  { id: "co-hope",         category: "conclusion", grades: "6-8", text: "I hope {what you want your reader to do or believe}." }
];
