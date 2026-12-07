/*
  State store: the essay, pure update operations, and undo/redo.
  Never touches storage.
*/
(function (root) {
  'use strict';
  var SB = root.SB || (root.SB = {});

  var MAX_PARAGRAPHS = 6;
  var MAX_SLOT = 120;
  var MAX_TITLE = 120;
  var MAX_FREE_TEXT = 4000;
  var HISTORY = 50;

  function blankEssay() {
    return {
      version: 1,
      savedAt: null,
      title: '',
      paragraphs: [
        { id: 'p1', kind: 'intro', blocks: [] },
        { id: 'p2', kind: 'body', blocks: [] },
        { id: 'p3', kind: 'conclusion', blocks: [] }
      ]
    };
  }

  // Plain text only: no line breaks or control characters, capped length.
  function cleanText(s, max) {
    return String(s == null ? '' : s)
      .replace(/[\r\n\t\v\f\u2028\u2029]+/g, ' ')
      .replace(/[\u0000-\u001f\u007f\u200b-\u200d\ufeff]/g, '')
      .slice(0, max == null ? MAX_SLOT : max);
  }

  // Free-writing text: one paragraph, so line breaks become spaces; capped length.
  function cleanParagraph(s) {
    return cleanText(String(s == null ? '' : s).replace(/[\r\n]+/g, ' '), MAX_FREE_TEXT);
  }

  function isFree(p) { return !!p && p.mode === 'text'; }

  function idNum(id) { var n = parseInt(String(id).slice(1), 10); return isNaN(n) ? 0 : n; }

  function maxId(essay) {
    var m = 0;
    essay.paragraphs.forEach(function (p) {
      m = Math.max(m, idNum(p.id));
      p.blocks.concat(p.saved || []).forEach(function (b) { m = Math.max(m, idNum(b.id)); });
    });
    return m;
  }

  function hasText(essay) {
    if (essay.title.trim()) return true;
    return essay.paragraphs.some(function (p) {
      if (isFree(p)) return p.text.trim() !== '';
      return p.blocks.some(function (b) {
        return Object.keys(b.values).some(function (k) { return b.values[k].trim() !== ''; });
      });
    });
  }

  function find(essay, blockId) {
    for (var pi = 0; pi < essay.paragraphs.length; pi++) {
      var bs = essay.paragraphs[pi].blocks;
      for (var bi = 0; bi < bs.length; bi++) if (bs[bi].id === blockId) return { pi: pi, bi: bi, block: bs[bi] };
    }
    return null;
  }

  function withParagraphs(essay, paragraphs) {
    return Object.assign({}, essay, { paragraphs: paragraphs });
  }

  function replaceBlocks(essay, pi, blocks) {
    var ps = essay.paragraphs.slice();
    ps[pi] = Object.assign({}, ps[pi], { blocks: blocks });
    return withParagraphs(essay, ps);
  }

  // ---- Pure operations: (essay, ...) -> new essay, or the same essay if nothing changed.
  var ops = {
    blankEssay: blankEssay,
    cleanText: cleanText,
    cleanParagraph: cleanParagraph,
    isFree: isFree,
    hasText: hasText,
    find: find,
    maxId: maxId,

    setTitle: function (essay, value) {
      var v = cleanText(value, MAX_TITLE);
      return v === essay.title ? essay : Object.assign({}, essay, { title: v });
    },

    setSlot: function (essay, blockId, key, value) {
      var f = find(essay, blockId);
      if (!f || !Object.prototype.hasOwnProperty.call(f.block.values, key)) return essay;
      var v = cleanText(value, MAX_SLOT);
      if (f.block.values[key] === v) return essay;
      var values = Object.assign({}, f.block.values);
      values[key] = v;
      var blocks = essay.paragraphs[f.pi].blocks.slice();
      blocks[f.bi] = Object.assign({}, f.block, { values: values });
      return replaceBlocks(essay, f.pi, blocks);
    },

    // index null/undefined = append to the bottom of the stack
    addBlock: function (essay, paraId, blockId, stem, index) {
      var pi = essay.paragraphs.findIndex(function (p) { return p.id === paraId; });
      if (pi < 0 || !stem || isFree(essay.paragraphs[pi])) return essay;
      var values = {};
      stem.slotOrder.forEach(function (k) { values[k] = ''; });
      var blocks = essay.paragraphs[pi].blocks.slice();
      var at = index == null ? blocks.length : Math.max(0, Math.min(index, blocks.length));
      blocks.splice(at, 0, { id: blockId, stemId: stem.id, values: values });
      return replaceBlocks(essay, pi, blocks);
    },

    // toIndex is the gap index counted with the moved block still in place.
    moveBlock: function (essay, blockId, toParaId, toIndex) {
      var f = find(essay, blockId);
      var ti = essay.paragraphs.findIndex(function (p) { return p.id === toParaId; });
      if (!f || ti < 0 || isFree(essay.paragraphs[ti])) return essay;
      var at = toIndex;
      if (ti === f.pi && f.bi < at) at -= 1;
      if (ti === f.pi && at === f.bi) return essay;
      var ps = essay.paragraphs.slice();
      var from = ps[f.pi].blocks.slice();
      from.splice(f.bi, 1);
      ps[f.pi] = Object.assign({}, ps[f.pi], { blocks: from });
      var to = ps[ti].blocks.slice();
      at = Math.max(0, Math.min(at, to.length));
      to.splice(at, 0, f.block);
      ps[ti] = Object.assign({}, ps[ti], { blocks: to });
      return withParagraphs(essay, ps);
    },

    // Move one step; crosses into the neighboring paragraph at the edges.
    moveBlockBy: function (essay, blockId, delta) {
      var f = find(essay, blockId);
      if (!f) return essay;
      var p = essay.paragraphs[f.pi];
      var ps = essay.paragraphs;
      var i;
      if (delta < 0) {
        if (f.bi > 0) return ops.moveBlock(essay, blockId, p.id, f.bi - 1);
        for (i = f.pi - 1; i >= 0 && isFree(ps[i]); i--);
        if (i < 0) return essay;
        return ops.moveBlock(essay, blockId, ps[i].id, ps[i].blocks.length);
      }
      if (f.bi < p.blocks.length - 1) return ops.moveBlock(essay, blockId, p.id, f.bi + 2);
      for (i = f.pi + 1; i < ps.length && isFree(ps[i]); i++);
      if (i >= ps.length) return essay;
      return ops.moveBlock(essay, blockId, ps[i].id, 0);
    },

    duplicateBlock: function (essay, blockId, newId) {
      var f = find(essay, blockId);
      if (!f) return essay;
      var blocks = essay.paragraphs[f.pi].blocks.slice();
      blocks.splice(f.bi + 1, 0, { id: newId, stemId: f.block.stemId, values: Object.assign({}, f.block.values) });
      return replaceBlocks(essay, f.pi, blocks);
    },

    deleteBlock: function (essay, blockId) {
      var f = find(essay, blockId);
      if (!f) return essay;
      var blocks = essay.paragraphs[f.pi].blocks.slice();
      blocks.splice(f.bi, 1);
      return replaceBlocks(essay, f.pi, blocks);
    },

    // New body paragraph goes at index, or (if no index) before the last
    // Conclusion, or at the end.
    addParagraph: function (essay, paraId, index) {
      if (essay.paragraphs.length >= MAX_PARAGRAPHS) return essay;
      var ps = essay.paragraphs.slice();
      var at = ps.length;
      if (index != null) at = Math.max(0, Math.min(index, ps.length));
      else for (var i = ps.length - 1; i >= 0; i--) if (ps[i].kind === 'conclusion') { at = i; break; }
      ps.splice(at, 0, { id: paraId, kind: 'body', blocks: [] });
      return withParagraphs(essay, ps);
    },

    // Turn a paragraph's blocks into editable text. text is the composed paragraph
    // (from compose.paragraphText); cats are the stem categories it used, so the
    // checklist keeps their credit. The blocks are kept in `saved`, so toBlocks
    // can put them back exactly as they were.
    toFreeText: function (essay, paraId, text, cats) {
      var pi = essay.paragraphs.findIndex(function (p) { return p.id === paraId; });
      if (pi < 0 || isFree(essay.paragraphs[pi])) return essay;
      var ps = essay.paragraphs.slice();
      ps[pi] = { id: ps[pi].id, kind: ps[pi].kind, mode: 'text', text: cleanParagraph(text), cats: (cats || []).slice(), blocks: [], saved: ps[pi].blocks };
      return withParagraphs(essay, ps);
    },

    setParagraphText: function (essay, paraId, text) {
      var pi = essay.paragraphs.findIndex(function (p) { return p.id === paraId; });
      if (pi < 0 || !isFree(essay.paragraphs[pi])) return essay;
      var v = cleanParagraph(text);
      if (v === essay.paragraphs[pi].text) return essay;
      var ps = essay.paragraphs.slice();
      ps[pi] = Object.assign({}, ps[pi], { text: v });
      return withParagraphs(essay, ps);
    },

    // Back from free writing to the blocks the paragraph had before. The free
    // text is dropped (undo brings it back); it is never parsed into blocks.
    toBlocks: function (essay, paraId) {
      var pi = essay.paragraphs.findIndex(function (p) { return p.id === paraId; });
      if (pi < 0 || !isFree(essay.paragraphs[pi])) return essay;
      var ps = essay.paragraphs.slice();
      ps[pi] = { id: ps[pi].id, kind: ps[pi].kind, blocks: (ps[pi].saved || []).slice() };
      return withParagraphs(essay, ps);
    },

    // Only body paragraphs can be removed: every essay keeps its introduction
    // and conclusion.
    removeParagraph: function (essay, paraId) {
      if (essay.paragraphs.length <= 1) return essay;
      var target = essay.paragraphs.find(function (p) { return p.id === paraId; });
      if (!target || target.kind !== 'body') return essay;
      var ps = essay.paragraphs.filter(function (p) { return p.id !== paraId; });
      return ps.length === essay.paragraphs.length ? essay : withParagraphs(essay, ps);
    }
  };

  // ---- Store with undo/redo (in memory only).
  function createStore(initial) {
    var current = initial;
    var counter = maxId(initial) + 1;
    var undo = [];
    var redo = [];
    var lastKey = null;

    function push(list, essay) { list.push(essay); if (list.length > HISTORY) list.shift(); }

    function commit(next, opts) {
      if (!next || next === current) return false;
      var key = opts && opts.coalesce;
      if (!(key && key === lastKey)) push(undo, current);
      redo = [];
      lastKey = key || null;
      current = next;
      return true;
    }

    return {
      get essay() { return current; },
      newId: function (prefix) { return prefix + (counter++); },
      update: function (fn, opts) { return commit(fn(current), opts); },
      // Swap in another essay (e.g. from another tab) as one undoable action.
      load: function (essay) {
        counter = Math.max(counter, maxId(essay) + 1);
        return commit(essay, null);
      },
      undo: function () {
        if (!undo.length) return false;
        push(redo, current);
        current = undo.pop();
        lastKey = null;
        return true;
      },
      redo: function () {
        if (!redo.length) return false;
        push(undo, current);
        current = redo.pop();
        lastKey = null;
        return true;
      },
      canUndo: function () { return undo.length > 0; },
      canRedo: function () { return redo.length > 0; },
      historySize: function () { return undo.length; },
      breakCoalesce: function () { lastKey = null; },
      reset: function (essay) {
        current = essay;
        undo = [];
        redo = [];
        lastKey = null;
        counter = Math.max(counter, maxId(essay) + 1);
      }
    };
  }

  SB.ops = ops;
  SB.createStore = createStore;
  SB.LIMITS = { paragraphs: MAX_PARAGRAPHS, slot: MAX_SLOT, title: MAX_TITLE, freeText: MAX_FREE_TEXT, history: HISTORY };
})(typeof window !== 'undefined' ? window : globalThis);
