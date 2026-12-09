'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src');
function load(extra) {
  const ctx = vm.createContext(Object.assign({ console }, extra || {}));
  for (const f of ['strings.js', 'stems.js', 'storage.js', 'store.js', 'compose.js']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}
const ctx = load();
const SB = ctx.SB;
const catalog = SB.catalog.build(ctx.STEM_CATEGORIES, ctx.STEMS);
const { ops, compose } = SB;

// Build an essay from [[stemId, {slot label: value}], ...] per paragraph.
function essay(title, paras) {
  let n = 1;
  const kinds = paras.length === 1 ? ['intro'] : paras.map((_, i) => (i === 0 ? 'intro' : i === paras.length - 1 ? 'conclusion' : 'body'));
  return {
    version: 1, savedAt: null, title,
    paragraphs: paras.map((blocks, i) => ({
      id: 'p' + n++, kind: kinds[i],
      blocks: blocks.map(([stemId, byLabel]) => {
        const stem = catalog.byId[stemId];
        assert.ok(stem, 'unknown stem ' + stemId);
        const values = {};
        stem.slotOrder.forEach((k) => { values[k] = (byLabel || {})[stem.slots[k].label] || ''; });
        return { id: 'b' + n++, stemId, values };
      })
    }))
  };
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const text = (e) => compose.essayText(compose.model(e, catalog, 'essay title'));

test('stem list: 7 categories, each with stems, unique ids, evidence has a source', () => {
  assert.equal(catalog.categories.length, 7);
  for (const c of catalog.categories) {
    const n = catalog.byCategory[c.id].length;
    assert.ok(n >= 1, `${c.id} has no stems`);
  }
  assert.equal(Object.keys(catalog.byId).length, ctx.STEMS.length);
  catalog.byCategory.evidence.forEach((s) => assert.ok(s.slotOrder.some((k) => s.slots[k].isSource), s.id));
  assert.equal(catalog.categories.filter((c) => c.check).length, 5);
});

const FIXTURES = [
  ['1 empty essay', essay('', [[], [], []]), '[essay title]\n'],
  ['2 empty slots show labels',
    essay('Bees', [[['ev-according', {}]]]),
    'Bees\n\nAccording to [source name], [your evidence].\n'],
  ['3 question-mark stem',
    essay('Sky', [[['intro-wondered', { question: 'why the sky is blue' }]]]),
    'Sky\n\nHave you ever wondered why the sky is blue?\n'],
  ['4 question mark not doubled',
    essay('Sky', [[['intro-wondered', { question: 'why the sky is blue?' }]]]),
    'Sky\n\nHave you ever wondered why the sky is blue?\n'],
  ['5 quotation stem',
    essay('Dreams', [[['ev-quote', { 'source name': 'Dr. King', quotation: 'I have a dream' }]]]),
    'Dreams\n\nAs Dr. King said, "I have a dream."\n'],
  ['6 quotation stem with student period',
    essay('Dreams', [[['ev-quote', { 'source name': 'Dr. King', quotation: 'I have a dream.' }]]]),
    'Dreams\n\nAs Dr. King said, "I have a dream."\n'],
  ['7 capitalizes a leading slot and trims spaces',
    essay('  Octopus   facts ', [[['intro-important', { topic: '  octopus   brains ', reason: 'they   are  odd' }]]]),
    'Octopus facts\n\nOctopus brains is important because they are odd.\n'],
  ['8 leading blank is not changed',
    essay('X', [[['ev-reports', { 'fact or number': '8 arms' }]]]),
    'X\n\n[source name] reports that 8 arms.\n'],
  ['9 three paragraphs joined with blank lines',
    essay('Why Octopuses Are So Smart', [
      [['intro-didyouknow', { 'interesting fact': 'octopuses can open jars from the inside' }],
        ['intro-realize', { 'surprising fact': 'they have three hearts' }]],
      [['main-onething', { topic: 'octopus brains', 'main idea': 'most of their neurons are in their arms' }],
        ['ev-according', { 'your evidence': 'arms can work on their own' }]],
      [['co-conclusion', { 'restate your main point': 'octopuses are clever' }]]
    ]),
    'Why Octopuses Are So Smart\n\n' +
    'Did you know that octopuses can open jars from the inside? Many people don\'t realize that they have three hearts.\n\n' +
    'One important thing to know about octopus brains is most of their neurons are in their arms. According to [source name], arms can work on their own.\n\n' +
    'In conclusion, octopuses are clever.\n'],
  ['10 empty middle paragraph is skipped',
    essay('T', [[['tr-however', { 'different idea': 'not all agree' }]], [], [['co-sumup', { 'main ideas': 'bees matter' }]]]),
    'T\n\nHowever, not all agree.\n\nTo sum up, bees matter.\n']
];

for (const [name, e, expected] of FIXTURES) {
  test('preview fixture ' + name, () => assert.equal(text(e), expected));
}

test('copy/download text is built from the same pieces as the preview', () => {
  const e = FIXTURES[8][1];
  const m = compose.model(e, catalog, 'essay title');
  const fromPieces = [compose.piecesText([m.title])]
    .concat(m.paragraphs.map((p) => p.sentences.map(compose.piecesText).join(' ')).filter(Boolean)).join('\n\n') + '\n';
  assert.equal(compose.essayText(m), fromPieces);
});

test('word count counts stems and filled slots, not placeholders or title', () => {
  const e = essay('Lots of title words', [[['ev-according', { 'source name': 'NASA' }]]]);
  // "According to NASA" = 3; [your evidence] excluded
  assert.equal(compose.wordCount(compose.model(e, catalog)), 3);
  assert.equal(compose.countBlanks(compose.model(e, catalog)), 1);
});

test('pasted formatted text becomes plain text of at most 120 characters', () => {
  const pasted = 'Line one\r\nline\ttwo\u2028 ' + 'x'.repeat(200);
  const v = ops.cleanText(pasted, 120);
  assert.ok(v.length <= 120);
  assert.ok(!/[\r\n\t\u2028]/.test(v));
  let e = essay('', [[['ex-means', {}]]]);
  const id = e.paragraphs[0].blocks[0].id;
  e = ops.setSlot(e, id, 'explanation', pasted);
  assert.equal(e.paragraphs[0].blocks[0].values.explanation.length, 120);
});

test('undo/redo keep 50 actions and drop the 51st oldest', () => {
  const store = SB.createStore(ops.blankEssay());
  for (let i = 1; i <= 51; i++) store.update((e) => ops.setTitle(e, 'v' + i));
  assert.equal(store.historySize(), 50);
  let n = 0;
  while (store.undo()) n++;
  assert.equal(n, 50);
  assert.equal(store.essay.title, 'v1'); // the blank state (before v1) was dropped
  assert.ok(store.redo());
  assert.equal(store.essay.title, 'v2');
});

test('typing in one slot is one undo step', () => {
  const store = SB.createStore(ops.blankEssay());
  'hello'.split('').forEach((_, i) => store.update((e) => ops.setTitle(e, 'hello'.slice(0, i + 1)), { coalesce: 'title' }));
  assert.equal(store.historySize(), 1);
  store.undo();
  assert.equal(store.essay.title, '');
});

test('checklist: Evidence is done only when the source slot has text', () => {
  let e = essay('', [[['ev-according', { 'your evidence': 'arms think' }]]]);
  let ev = compose.checklist(e, catalog).find((i) => i.id === 'evidence');
  assert.equal(ev.done, false);
  assert.equal(ev.needsSource, true);
  e = essay('', [[['ev-according', { 'your evidence': 'arms think', 'source name': 'NatGeo' }]]]);
  ev = compose.checklist(e, catalog).find((i) => i.id === 'evidence');
  assert.equal(ev.done, true);
  assert.equal(ev.needsSource, false);
});

test('block ops: add, move across paragraphs, duplicate, delete, paragraph limits', () => {
  const store = SB.createStore(ops.blankEssay());
  const stem = catalog.byId['main-first'];
  const a = store.newId('b');
  const b = store.newId('b');
  store.update((e) => ops.addBlock(e, 'p2', a, stem));
  store.update((e) => ops.addBlock(e, 'p2', b, stem, 0));
  assert.deepEqual(plain(store.essay.paragraphs[1].blocks.map((x) => x.id)), [b, a]);
  store.update((e) => ops.moveBlock(e, b, 'p2', 2));
  assert.deepEqual(plain(store.essay.paragraphs[1].blocks.map((x) => x.id)), [a, b]);
  store.update((e) => ops.moveBlockBy(e, a, -1));
  assert.deepEqual(plain(store.essay.paragraphs[0].blocks.map((x) => x.id)), [a]);
  assert.equal(store.update((e) => ops.moveBlockBy(e, a, -1)), false, 'first block cannot move up');
  const c = store.newId('b');
  store.update((e) => ops.duplicateBlock(e, a, c));
  assert.equal(store.essay.paragraphs[0].blocks.length, 2);
  store.update((e) => ops.deleteBlock(e, c));
  assert.equal(store.essay.paragraphs[0].blocks.length, 1);
  const mid = store.newId('p');
  store.update((e) => ops.addParagraph(e, mid, 1));
  assert.equal(store.essay.paragraphs[1].id, mid, 'inserts between Introduction and Body');
  for (let i = 0; i < 4; i++) { const id = store.newId('p'); store.update((e) => ops.addParagraph(e, id)); }
  assert.equal(store.update((e) => ops.addParagraph(e, 'p99', 2)), false, 'no seventh paragraph');
  assert.equal(store.essay.paragraphs.length, 6);
  assert.equal(store.essay.paragraphs[5].kind, 'conclusion');
  for (const p of store.essay.paragraphs.slice()) store.update((e) => ops.removeParagraph(e, p.id));
  assert.deepEqual(plain(store.essay.paragraphs.map((p) => p.kind)), ['intro', 'conclusion'], 'introduction and conclusion cannot be removed');
});

test('ids stay unique after load: counter restarts above the highest saved id', () => {
  const e = essay('', [[['main-first', {}]], [], [['main-first', {}]]]);
  const store = SB.createStore(e);
  const highest = ops.maxId(e);
  assert.equal(store.newId('b'), 'b' + (highest + 1));
});

// ---- Storage module against a fake localStorage
function fakeStorage(opts) {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      if (opts && opts.full) { const err = new Error('full'); err.name = 'QuotaExceededError'; throw err; }
      data.set(k, String(v));
    },
    removeItem: (k) => data.delete(k)
  };
}

test('storage: save then load restores the essay under the one key', () => {
  const ls = fakeStorage();
  const c = load({ localStorage: ls });
  const cat = c.SB.catalog.build(c.STEM_CATEGORIES, c.STEMS);
  const e = essay('Bees', [[['ev-according', { 'source name': 'NASA', 'your evidence': 'bees fly' }]], [], []]);
  assert.equal(c.SB.storage.save(e).status, 'ok');
  assert.deepEqual([...ls.data.keys()], ['stemblocks:v1']);
  const r = c.SB.storage.load(cat);
  assert.equal(r.status, 'ok');
  assert.equal(r.essay.title, 'Bees');
  assert.deepEqual(plain(r.essay.paragraphs), plain(e.paragraphs));
  assert.ok(c.SB.storage.clear());
  assert.equal(ls.data.size, 0);
  assert.equal(c.SB.storage.load(cat).status, 'empty');
});

test('storage: bad entries are rejected', () => {
  const ls = fakeStorage();
  const c = load({ localStorage: ls });
  const cat = c.SB.catalog.build(c.STEM_CATEGORIES, c.STEMS);
  const good = JSON.parse(JSON.stringify(essay('T', [[['main-first', { 'main idea': 'x' }]]])));
  const cases = {
    'wrong version': Object.assign({}, good, { version: 2 }),
    'unknown stem': { ...good, paragraphs: [{ ...good.paragraphs[0], blocks: [{ id: 'b9', stemId: 'nope', values: {} }] }] },
    'proto stem id': { ...good, paragraphs: [{ ...good.paragraphs[0], blocks: [{ id: 'b9', stemId: '__proto__', values: {} }] }] },
    'slot not text': { ...good, paragraphs: [{ ...good.paragraphs[0], blocks: [{ id: 'b9', stemId: 'main-first', values: { 'main-idea': 5 } }] }] },
    'slot too long': { ...good, paragraphs: [{ ...good.paragraphs[0], blocks: [{ id: 'b9', stemId: 'main-first', values: { 'main-idea': 'x'.repeat(121) } }] }] },
    'seven paragraphs': { ...good, paragraphs: Array.from({ length: 7 }, (_, i) => ({ id: 'p' + (i + 1), kind: 'body', blocks: [] })) }
  };
  for (const [name, bad] of Object.entries(cases)) {
    ls.data.set('stemblocks:v1', JSON.stringify(bad));
    assert.equal(c.SB.storage.load(cat).status, 'invalid', name);
  }
  ls.data.set('stemblocks:v1', '{not json');
  assert.equal(c.SB.storage.load(cat).status, 'invalid');
  ls.data.set('stemblocks:v1', JSON.stringify(good));
  assert.equal(c.SB.storage.load(cat).status, 'ok');
});

test('storage: full or unavailable storage is reported, not thrown', () => {
  const c1 = load({ localStorage: fakeStorage({ full: true }) });
  assert.equal(c1.SB.storage.save(ops.blankEssay()).status, 'full');
  const c2 = load({});
  Object.defineProperty(c2, 'localStorage', { get() { throw new Error('SecurityError'); } });
  assert.equal(c2.SB.storage.save(ops.blankEssay()).status, 'off');
  assert.equal(c2.SB.storage.load(catalog).status, 'off');
});

test('build check fails on network calls and on storage outside the storage module', () => {
  const { check } = require('../build.js');
  const ok = { 'storage.js': fs.readFileSync(path.join(SRC, 'storage.js'), 'utf8'), 'app.js': 'var a = 1;' };
  assert.deepEqual(check(ok), []);
  assert.ok(check({ ...ok, 'app.js': 'fetch("/x")' }).length);
  assert.ok(check({ ...ok, 'app.js': 'navigator.sendBeacon("/x")' }).length);
  assert.ok(check({ ...ok, 'app.js': 'var s = "https://evil.example/x.js"' }).length);
  assert.ok(check({ ...ok, 'app.js': 'localStorage.setItem("x", 1)' }).length);
  assert.ok(check({ ...ok, 'app.js': 'document.cookie = "a=b"' }).length);
  assert.ok(check({ ...ok, 'styles.css': '@import url(https://fonts.example/x.css);' }).length);
  assert.ok(check({ ...ok, 'storage.js': ok['storage.js'].replace("ls.removeItem(KEY)", "ls.removeItem('other')") }).length);
  assert.ok(check({ ...ok, 'storage.js': ok['storage.js'] + '\nsessionStorage.x = 1;' }).length);
});

test('index.html may hold links and link-preview tags, but nothing the browser would fetch', () => {
  const { check } = require('../build.js');
  const real = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  assert.deepEqual(check({ 'index.html': real }), []);
  assert.ok(real.includes('og:image') && real.includes('github.com'), 'the real page has the tags this test is about');
  const page = (s) => check({ 'index.html': real.replace('</body>', s + '</body>') });
  assert.ok(page('<script src="https://evil.example/x.js"></script>').length);
  assert.ok(page('<img src="https://evil.example/p.png" alt="">').length);
  assert.ok(page('<link rel="stylesheet" href="https://evil.example/s.css">').length);
  assert.ok(page('<link rel="preload" href="https://evil.example/x" as="fetch">').length);
  assert.ok(page('<iframe src="//evil.example/"></iframe>').length);
});

// ---------------------------------------------------------------- free writing and requirements
test('free writing: blocks become editable text, undo brings the blocks back', () => {
  const e = essay('Octopuses', [[['intro-didyouknow', { 'interesting fact': 'octopuses have three hearts' }]], [['ev-according', { 'your evidence': 'they have blue blood' }]], []]);
  const m = compose.model(e, catalog, 'essay title');
  const p0 = e.paragraphs[0];
  const store = SB.createStore(e);
  store.update((x) => ops.toFreeText(x, p0.id, compose.paragraphText(m.paragraphs[0]), compose.paragraphCats(p0, catalog)));
  const free = store.essay.paragraphs[0];
  assert.equal(free.mode, 'text');
  assert.equal(free.text, 'Did you know that octopuses have three hearts?');
  assert.deepEqual(plain(free.cats), ['intro']);
  store.update((x) => ops.setParagraphText(x, p0.id, 'Octopuses have\nthree hearts.'));
  assert.equal(store.essay.paragraphs[0].text, 'Octopuses have three hearts.', 'line breaks become spaces');
  assert.match(text(store.essay), /^Octopuses\n\nOctopuses have three hearts\.\n\nAccording to \[source name\]/);
  assert.equal(compose.checklist(store.essay, catalog).find((i) => i.id === 'intro').done, true, 'intro keeps its checklist credit');
  store.undo(); store.undo();
  assert.equal(store.essay.paragraphs[0].mode, undefined);
  assert.equal(store.essay.paragraphs[0].blocks.length, 1);
});

test('free writing: Back to blocks restores the blocks exactly, ignoring the edited text', () => {
  const e = essay('T', [[['intro-didyouknow', { 'interesting fact': 'cats purr' }], ['main-first', { 'main idea': 'cats are great' }]], [], []]);
  const before = plain(e.paragraphs[0].blocks);
  let x = ops.toFreeText(e, 'p1', 'Did you know that cats purr? First, cats are great.', ['intro', 'main']);
  x = ops.setParagraphText(x, 'p1', 'Something completely different.');
  const back = ops.toBlocks(x, 'p1');
  assert.equal(back.paragraphs[0].mode, undefined);
  assert.deepEqual(plain(back.paragraphs[0].blocks), before);
  assert.equal(ops.toBlocks(back, 'p1'), back, 'already blocks: no change');
  const saved = SB.storage.validate(plain(SB.storage.toDoc(x, null)), catalog);
  assert.deepEqual(plain(ops.toBlocks(saved, 'p1').paragraphs[0].blocks), before, 'the saved blocks survive a save and load');
  assert.equal(ops.maxId(x), ops.maxId(e), 'saved block ids still count toward new ids');
  const old = SB.storage.validate({ version: 1, savedAt: null, title: '', paragraphs: [{ id: 'p1', kind: 'intro', mode: 'text', text: 'x', cats: [] }] }, catalog);
  assert.deepEqual(plain(ops.toBlocks(old, 'p1').paragraphs[0].blocks), [], 'free text saved before this change goes back to empty blocks');
  const dup = plain(SB.storage.toDoc(x, null));
  dup.paragraphs[1].blocks = [{ id: dup.paragraphs[0].saved[0].id, stemId: 'main-first', values: {} }];
  assert.equal(SB.storage.validate(dup, catalog), null, 'a saved block id cannot repeat elsewhere');
});

test('free writing: leftover [placeholders] count as blanks; blocks cannot be added or moved into free text', () => {
  const e = essay('T', [[['ev-according', { 'your evidence': 'x' }]], [['main-first', { 'main idea': 'y' }]], []]);
  const m = compose.model(e, catalog, 't');
  const conv = ops.toFreeText(e, 'p1', compose.paragraphText(m.paragraphs[0]), []);
  assert.equal(compose.countBlanks(compose.model(conv, catalog, 't')), 1);
  assert.equal(ops.addBlock(conv, 'p1', 'b99', catalog.byId['main-first']), conv);
  const bodyBlock = conv.paragraphs[1].blocks[0].id;
  assert.equal(ops.moveBlock(conv, bodyBlock, 'p1', 0), conv);
  assert.equal(ops.moveBlockBy(conv, bodyBlock, -1), conv, 'Move up skips the free paragraph and stops at the top');
});

test('free writing: saved and restored through validate; bad free text is rejected', () => {
  const e = ops.toFreeText(essay('T', [[], [], []]), 'p2', 'My own words.', ['main']);
  const doc = SB.storage.toDoc(e, null);
  const back = SB.storage.validate(plain(doc), catalog);
  assert.equal(back.paragraphs[1].text, 'My own words.');
  assert.equal(SB.storage.validate({ ...plain(doc), paragraphs: [{ id: 'p1', kind: 'intro', mode: 'text', text: 'x'.repeat(5000) }] }, catalog), null);
  assert.equal(SB.storage.validate({ ...plain(doc), paragraphs: [{ id: 'p1', kind: 'intro', mode: 'text', text: 'x', cats: ['nope'] }] }, catalog), null);
  assert.equal(SB.storage.validate({ ...plain(doc), paragraphs: [{ id: 'p1', kind: 'intro', mode: 'poem', blocks: [] }] }, catalog), null);
});

test('requirements: word and paragraph targets', () => {
  const e = essay('T', [[['intro-didyouknow', { 'interesting fact': 'cats sleep a lot' }]], [], []]);
  const m = compose.model(e, catalog, 't');
  assert.deepEqual(plain(compose.requirements(m, null)), []);
  const r = compose.requirements(m, { min_words: 10, max_words: 300, min_paragraphs: 3, max_paragraphs: null });
  assert.deepEqual(plain(r), [
    { id: 'words', count: 8, min: 10, max: 300, ok: false, state: 'under' },
    { id: 'paragraphs', count: 1, min: 3, max: null, ok: false, state: 'under' }
  ]);
  assert.equal(compose.requirements(m, { max_words: 5 })[0].state, 'over');
  assert.equal(compose.requirements(m, { min_words: 8, max_words: 8 })[0].ok, true);
});

// ---------------------------------------------------------------- sample class
test('sample class: every essay is valid, and the roster tells the intended story', () => {
  const c = load();
  c.window = c;
  vm.runInContext(fs.readFileSync(path.join(SRC, 'demo-class.js'), 'utf8'), c, { filename: 'demo-class.js' });
  const cat = c.SB.catalog.build(c.STEM_CATEGORIES, c.STEMS);
  const d = c.SB.demoClass.load(cat);
  const a = d.assignment;
  const meets = {};
  for (const s of d.students) {
    if (!s.essay) { meets[s.name] = null; continue; }
    const essay = c.SB.storage.validate(JSON.parse(JSON.stringify(s.essay.doc)), cat);
    assert.ok(essay, s.name + "'s sample essay is valid");
    const m = c.SB.compose.model(essay, cat, 't');
    meets[s.name] = c.SB.compose.requirements(m, a).every((r) => r.ok);
  }
  assert.deepEqual(plain(meets), { Maya: true, Jordan: false, Sam: false, Priya: true, Diego: false, Alex: null });
  assert.equal(d.students.filter((s) => s.featured).map((s) => s.name).join(), 'Jordan');
  assert.notEqual(c.SB.demoClass.load(cat).students[0].essay, d.students[0].essay, 'each load is a fresh copy');
});
