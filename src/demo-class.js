/*
  The sample class: one assignment and six made-up students, so anyone can see
  the teacher side (roster, goals, reading and sending back essays) and the
  student side without making accounts. It lives only in this page: nothing is
  read from or written to the server or the browser's storage, and a reload
  starts it fresh.

  Each essay is written as paragraphs of blocks: [stemId, value, value, ...]
  with values in the order the stem's blanks appear. A paragraph with `text`
  is one the student switched to free writing (`blocks` are the ones it had).
*/
(function () {
  'use strict';
  const SB = window.SB;
  const SRC = 'the article we read in class';
  const DAY = 86400000;

  const assignment = {
    id: 'demo',
    title: 'Should our school start later?',
    instructions: 'Take a side: should our middle school start at 9:00 instead of 7:45? Give at least two reasons, use evidence from the article we read in class, and answer the other side.',
    min_words: 150, max_words: 350, min_paragraphs: 4, max_paragraphs: 5,
    allow_free_text: true,
    join_code: 'DEMO42',
    teacher: 'Ms. Rivera'
  };

  const students = [
    {
      name: 'Maya', status: 'submitted', ago: 26,
      title: 'Let Us Sleep',
      paragraphs: [
        { kind: 'intro', blocks: [
          ['intro-haveyouever', 'tried to learn fractions while you could barely keep your eyes open'],
          ['intro-believe', 'our school should start at 9:00', 'students who get more sleep learn more and feel better']
        ] },
        { kind: 'body', blocks: [
          ['main-onereason', 'school should start later', 'teenagers’ bodies are wired to fall asleep late'],
          ['ev-according', SRC, 'most teens cannot fall asleep before 11:00 at night'],
          ['ex-means', 'a 7:45 start gives them less than eight hours of sleep, even if they go to bed on time']
        ] },
        { kind: 'body', blocks: [
          ['cn-somesay', 'a later start would make after-school sports end too late'],
          ['cn-butreality', 'practices could start a little later too, and players would be more awake for them'],
          ['ex-leadsto', 'fewer tired athletes', 'helps keep them from getting hurt']
        ] },
        { kind: 'conclusion', text: 'That is why I believe our school should start at 9:00. An extra hour of sleep costs nothing, and it would help every student in our school learn, play and feel better.', cats: ['conclusion'], blocks: [
          ['co-thatswhy', 'our school should start at 9:00']
        ] }
      ]
    },
    {
      name: 'Jordan', status: 'returned', ago: 50, featured: true,
      note: 'Good start, Jordan! Your reasons are clear. Two things before you resubmit: add evidence from the article to your body paragraph, and add a paragraph that answers the other side.',
      title: 'School Should Start Later',
      paragraphs: [
        { kind: 'intro', blocks: [
          ['intro-should', 'Our school', 'start at 9:00 instead of 7:45', 'students are too tired to learn in the morning']
        ] },
        { kind: 'body', blocks: [
          ['main-first', 'kids would get more sleep'],
          ['ex-because', 'when you are tired it is hard to pay attention in first period'],
          ['tr-addition', 'fewer students would be late because they would not have to rush']
        ] },
        { kind: 'conclusion', blocks: [
          ['co-conclusion', 'school should start later so students can learn']
        ] }
      ]
    },
    {
      name: 'Sam', status: 'draft', ago: 7,
      title: '',
      paragraphs: [
        { kind: 'intro', blocks: [
          ['intro-wondered', 'why everyone looks like a zombie in first period']
        ] },
        { kind: 'body', blocks: [
          ['main-onereason', 'school should start later', ''],
          ['ev-according', '', '']
        ] },
        { kind: 'conclusion', blocks: [] }
      ]
    },
    {
      name: 'Priya', status: 'submitted', ago: 95,
      title: 'Why 9:00 Makes Sense',
      paragraphs: [
        { kind: 'intro', blocks: [
          ['intro-although', 'starting early teaches responsibility', 'tired students do not learn responsibility, they just fall asleep in class']
        ] },
        { kind: 'body', text: 'The biggest reason to start later is sleep. According to the article we read in class, teenagers need eight to ten hours of sleep every night, but most of us get about seven. When I stay up finishing homework and then wake up at 6:15, I can barely think in math. Starting at 9:00 would give students that missing hour.', cats: ['main', 'evidence', 'explain'], blocks: [
          ['main-mostimp', 'teenagers need more sleep than they get'],
          ['ev-according', SRC, 'teenagers need eight to ten hours of sleep every night']
        ] },
        { kind: 'body', blocks: [
          ['main-another', 'a later start', 'it could make the trip to school safer'],
          ['ev-reports', SRC, 'students who sleep more get into fewer car accidents'],
          ['ex-mattersto', 'families', 'many students ride with older brothers and sisters who drive']
        ] },
        { kind: 'body', blocks: [
          ['cn-understand', 'parents may have to change their work schedules', 'many families already have to work around a schedule that leaves kids exhausted'],
          ['cn-evenif', 'it takes some planning', 'healthier students are worth it']
        ] },
        { kind: 'conclusion', blocks: [
          ['co-allinall', 'a 9:00 start would help students sleep, learn and stay safe'],
          ['co-hope', 'our principal gives it a try next year']
        ] }
      ]
    },
    {
      name: 'Diego', status: 'draft', ago: 3,
      title: 'More Sleep, Better Grades',
      paragraphs: [
        { kind: 'intro', blocks: [
          ['intro-number', 'Most', 'the students in my class', 'say they do not get enough sleep on school nights'],
          ['intro-explain', 'why starting school at 9:00 would help students do better']
        ] },
        { kind: 'body', blocks: [
          ['main-onereason', 'a later start helps', 'well-rested students remember more'],
          ['ev-research', SRC, 'students at schools that start later get better grades in their first classes'],
          ['ex-shows', 'that sleep and learning go together']
        ] },
        { kind: 'body', blocks: [
          ['cn-worry', 'Some teachers', 'a later start means less time after school for homework help'],
          ['cn-notwhole', 'students could get help during a study period in the morning instead']
        ] },
        { kind: 'conclusion', blocks: [
          ['co-youshould', 'want better grades', 'support a later start']
        ] }
      ]
    },
    { name: 'Alex', status: 'none' }
  ];

  function buildEssay(s, catalog) {
    let n = 0;
    const id = (p) => p + (++n);
    const blocksOf = (list) => list.map(([stemId, ...vals]) => {
      const stem = catalog.byId[stemId];
      if (!stem) throw new Error('demo class: unknown stem ' + stemId);
      const values = {};
      stem.slotOrder.forEach((k, i) => { values[k] = vals[i] || ''; });
      return { id: id('b'), stemId, values };
    });
    const paragraphs = s.paragraphs.map((p) => {
      const pid = id('p');
      if (p.text != null) return { id: pid, kind: p.kind, mode: 'text', text: p.text, cats: p.cats || [], saved: blocksOf(p.blocks || []) };
      return { id: pid, kind: p.kind, blocks: blocksOf(p.blocks) };
    });
    return { version: 1, savedAt: null, title: s.title || '', paragraphs };
  }

  // A fresh copy of the class: { assignment, students: [{ id, name, essay: row|null }] }.
  // Essay rows look like the server's, so the same screens can show them.
  function load(catalog) {
    const now = Date.now();
    const a = Object.assign({}, assignment, { due_at: new Date(now + 5 * DAY).toISOString() });
    return {
      assignment: a,
      students: students.map((s, i) => {
        const sid = 'student-' + (i + 1);
        if (s.status === 'none') return { id: sid, name: s.name, essay: null };
        const at = new Date(now - s.ago * 60000).toISOString();
        return {
          id: sid, name: s.name, featured: !!s.featured,
          essay: {
            id: sid, title: s.title || '', status: s.status, doc: buildEssay(s, catalog),
            teacher_note: s.note || null, updated_at: at,
            submitted_at: s.status === 'draft' ? null : at
          }
        };
      })
    };
  }

  SB.demoClass = { load };
})();
