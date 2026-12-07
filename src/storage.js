/*
  Storage module.
  The ONLY code allowed to touch browser storage, and only the key below.
  The build check (build.js) fails if storage is used anywhere else.
*/
(function (root) {
  'use strict';
  var SB = root.SB || (root.SB = {});

  var KEY = 'stemblocks:v1';
  var VERSION = 1;
  var LIMITS = { slot: 120, title: 120, paragraphs: 6, blocksPerParagraph: 100, freeText: 4000, rawChars: 300000 };
  var KINDS = { intro: true, body: true, conclusion: true };
  var lastWritten = null;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  function area() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  // A clean copy of a paragraph's blocks, or null if anything is wrong.
  function cleanBlocks(list, catalog, seen) {
    if (!Array.isArray(list) || list.length > LIMITS.blocksPerParagraph) return null;
    var blocks = [];
    for (var j = 0; j < list.length; j++) {
      var b = list[j];
      if (!isObj(b) || typeof b.id !== 'string' || !/^b\d{1,9}$/.test(b.id) || seen[b.id]) return null;
      if (typeof b.stemId !== 'string' || !has(catalog.byId, b.stemId)) return null;
      if (!isObj(b.values)) return null;
      seen[b.id] = true;
      var stem = catalog.byId[b.stemId];
      var values = {};
      for (var k in b.values) {
        if (!has(b.values, k)) continue;
        var v = b.values[k];
        if (typeof v !== 'string' || v.length > LIMITS.slot) return null;
      }
      for (var s = 0; s < stem.slotOrder.length; s++) {
        var key = stem.slotOrder[s];
        values[key] = has(b.values, key) ? b.values[key] : '';
      }
      blocks.push({ id: b.id, stemId: b.stemId, values: values });
    }
    return blocks;
  }

  function docBlocks(list) {
    return list.map(function (b) { return { id: b.id, stemId: b.stemId, values: b.values }; });
  }

  // Returns a clean copy of the essay, or null if anything is wrong.
  function validate(data, catalog) {
    if (!isObj(data) || data.version !== VERSION) return null;
    if (typeof data.title !== 'string' || data.title.length > LIMITS.title) return null;
    if (data.savedAt != null && typeof data.savedAt !== 'string') return null;
    var ps = data.paragraphs;
    if (!Array.isArray(ps) || ps.length < 1 || ps.length > LIMITS.paragraphs) return null;
    var seen = Object.create(null);
    var paragraphs = [];
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (!isObj(p) || typeof p.id !== 'string' || !/^p\d{1,9}$/.test(p.id) || seen[p.id]) return null;
      if (typeof p.kind !== 'string' || !has(KINDS, p.kind)) return null;
      if (p.mode === 'text') {
        // A paragraph the student switched to free writing; `saved` holds the
        // blocks it had, for switching back.
        if (typeof p.text !== 'string' || p.text.length > LIMITS.freeText || /[\r\n]/.test(p.text)) return null;
        var cats = Array.isArray(p.cats) ? p.cats : [];
        if (cats.length > 20 || !cats.every(function (c) { return typeof c === 'string' && catalog.catById && has(catalog.catById, c); })) return null;
        seen[p.id] = true;
        var saved = p.saved == null ? [] : cleanBlocks(p.saved, catalog, seen);
        if (!saved) return null;
        paragraphs.push({ id: p.id, kind: p.kind, mode: 'text', text: p.text, cats: cats.slice(), blocks: [], saved: saved });
        continue;
      }
      if (p.mode != null) return null;
      seen[p.id] = true;
      var blocks = cleanBlocks(p.blocks, catalog, seen);
      if (!blocks) return null;
      paragraphs.push({ id: p.id, kind: p.kind, blocks: blocks });
    }
    return { version: VERSION, savedAt: data.savedAt || null, title: data.title, paragraphs: paragraphs };
  }

  function parse(raw, catalog) {
    if (typeof raw !== 'string' || raw.length > LIMITS.rawChars) return null;
    try { return validate(JSON.parse(raw), catalog); } catch (e) { return null; }
  }

  // -> { status: 'ok', essay } | { status: 'empty' } | { status: 'invalid' } | { status: 'off' }
  function load(catalog) {
    var ls = area();
    if (!ls) return { status: 'off' };
    var raw;
    try { raw = ls.getItem(KEY); } catch (e) { return { status: 'off' }; }
    if (raw == null) return { status: 'empty' };
    lastWritten = raw;
    var essay = parse(raw, catalog);
    return essay ? { status: 'ok', essay: essay } : { status: 'invalid' };
  }

  // The essay as a plain object: the saved format here, and the "doc" column on the server.
  function toDoc(essay, savedAt) {
    return {
      version: VERSION,
      savedAt: savedAt == null ? null : savedAt,
      title: essay.title,
      paragraphs: essay.paragraphs.map(function (p) {
        if (p.mode === 'text') return { id: p.id, kind: p.kind, mode: 'text', text: p.text, cats: (p.cats || []).slice(), saved: docBlocks(p.saved || []) };
        return { id: p.id, kind: p.kind, blocks: docBlocks(p.blocks) };
      })
    };
  }

  function serialize(essay, savedAt) { return JSON.stringify(toDoc(essay, savedAt)); }

  function isQuota(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  }

  // -> { status: 'ok', savedAt } | { status: 'full' } | { status: 'off' }
  function save(essay) {
    var ls = area();
    if (!ls) return { status: 'off' };
    var savedAt = new Date().toISOString();
    var json = serialize(essay, savedAt);
    try {
      ls.setItem(KEY, json);
      lastWritten = json;
      return { status: 'ok', savedAt: savedAt };
    } catch (e) {
      return { status: isQuota(e) ? 'full' : 'off' };
    }
  }

  function clear() {
    var ls = area();
    lastWritten = null;
    if (!ls) return false;
    try { ls.removeItem(KEY); return true; } catch (e) { return false; }
  }

  // Calls cb({ kind: 'changed' | 'deleted' | 'invalid', essay }) when ANOTHER tab
  // changes the saved essay. Browsers never fire this for this tab's own writes.
  function watch(catalog, cb) {
    if (!root.addEventListener) return;
    root.addEventListener('storage', function (e) {
      var ls = area();
      if (!ls || (e.storageArea && e.storageArea !== ls)) return;
      if (e.key !== KEY && e.key !== null) return;
      var raw;
      if (e.key === null) { try { raw = ls.getItem(KEY); } catch (err) { return; } } else { raw = e.newValue; }
      if (raw === lastWritten) return;
      lastWritten = raw;
      if (raw == null) { cb({ kind: 'deleted', essay: null }); return; }
      var essay = parse(raw, catalog);
      cb({ kind: essay ? 'changed' : 'invalid', essay: essay });
    });
  }

  SB.storage = { KEY: KEY, LIMITS: LIMITS, load: load, save: save, clear: clear, watch: watch, validate: validate, toDoc: toDoc };
})(typeof window !== 'undefined' ? window : globalThis);
