/*
  Compose: turns stems + essay into sentences, plain text, word counts and the
  checklist. Pure functions; used by the preview AND by every export so they
  always match.
*/
(function (root) {
  'use strict';
  var SB = root.SB || (root.SB = {});

  // ---- Catalog: normalize the teacher-editable stem list.
  function slug(label) {
    return String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'blank';
  }

  function parseStem(raw) {
    var segments = [];
    var slots = {};
    var slotOrder = [];
    var re = /\{([^{}]+)\}/g;
    var last = 0;
    var m;
    var text = String(raw.text || '');
    while ((m = re.exec(text))) {
      if (m.index > last) segments.push({ t: 'text', text: text.slice(last, m.index) });
      var label = m[1].trim();
      var key = slug(label);
      var n = 2;
      while (slots[key]) key = slug(label) + '-' + n++;
      slots[key] = { label: label, isSource: !!raw.source && raw.source.trim() === label };
      slotOrder.push(key);
      segments.push({ t: 'slot', key: key });
      last = re.lastIndex;
    }
    if (last < text.length) segments.push({ t: 'text', text: text.slice(last) });
    return { id: raw.id, category: raw.category, grades: raw.grades || '', text: text, segments: segments, slots: slots, slotOrder: slotOrder };
  }

  function buildCatalog(categories, stems) {
    var byId = Object.create(null);
    var byCategory = Object.create(null);
    var catById = Object.create(null);
    categories.forEach(function (c) { catById[c.id] = c; byCategory[c.id] = []; });
    stems.forEach(function (raw) {
      if (!raw || typeof raw.id !== 'string' || byId[raw.id] || !catById[raw.category]) return;
      var stem = parseStem(raw);
      byId[stem.id] = stem;
      byCategory[stem.category].push(stem);
    });
    return { categories: categories, catById: catById, byId: byId, byCategory: byCategory };
  }

  // ---- Sentences
  // A piece is { kind: 'text' | 'value' | 'blank', text, key? }.
  function rawPieces(block, stem) {
    return stem.segments.map(function (seg) {
      if (seg.t === 'text') return { kind: 'text', text: seg.text };
      var v = (block.values[seg.key] || '').replace(/\s+/g, ' ').trim();
      if (!v) return { kind: 'blank', text: '[' + stem.slots[seg.key].label + ']', key: seg.key };
      return { kind: 'value', text: v, key: seg.key };
    });
  }

  // Sentence cleanup: trim extra spaces, avoid doubled end marks, capitalize the
  // first letter. Never changes the student's words otherwise.
  function cleanPieces(pieces) {
    var out = [];
    pieces.forEach(function (orig) {
      var p = { kind: orig.kind, text: orig.text };
      if (orig.key) p.key = orig.key;
      if (p.kind === 'text') p.text = p.text.replace(/\s+/g, ' ');
      var prev = out[out.length - 1];
      if (prev && prev.kind === 'value' && p.kind === 'text' &&
          /[.!?]["'”’)]*$/.test(prev.text) && /^[.!?]/.test(p.text)) {
        p.text = p.text.slice(1);
      }
      if (prev && /\s$/.test(prev.text) && /^\s/.test(p.text)) p.text = p.text.replace(/^\s+/, '');
      if (p.text !== '') out.push(p);
    });
    if (out.length) {
      out[0].text = out[0].text.replace(/^\s+/, '');
      out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, '');
    }
    for (var i = 0; i < out.length; i++) {
      var p = out[i];
      if (p.kind === 'blank') break;
      var idx = p.text.search(/[\p{L}\p{N}]/u);
      if (idx === -1) continue;
      p.text = p.text.slice(0, idx) + p.text.charAt(idx).toUpperCase() + p.text.slice(idx + 1);
      break;
    }
    return out.filter(function (p) { return p.text !== ''; });
  }

  function sentence(block, stem) { return cleanPieces(rawPieces(block, stem)); }

  function piecesText(pieces) { return pieces.map(function (p) { return p.text; }).join(''); }

  // Free text as pieces; "[source name]"-style placeholders left over from the
  // blocks show and count as blanks.
  function freePieces(text) {
    var out = [];
    var re = /\[[^\[\]]{1,60}\]/g;
    var last = 0;
    var m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ kind: 'value', text: text.slice(last, m.index) });
      out.push({ kind: 'blank', text: m[0] });
      last = re.lastIndex;
    }
    if (last < text.length) out.push({ kind: 'value', text: text.slice(last) });
    return out;
  }

  // The whole essay as display-ready pieces.
  function model(essay, catalog, titleBlankLabel) {
    var t = essay.title.replace(/\s+/g, ' ').trim();
    return {
      title: t ? { kind: 'value', text: t } : { kind: 'blank', text: '[' + (titleBlankLabel || 'essay title') + ']' },
      paragraphs: essay.paragraphs.map(function (p) {
        if (p.mode === 'text') {
          var t = p.text.replace(/\s+/g, ' ').trim();
          return { id: p.id, kind: p.kind, free: true, sentences: t ? [freePieces(t)] : [] };
        }
        return {
          id: p.id,
          kind: p.kind,
          sentences: p.blocks
            .filter(function (b) { return catalog.byId[b.stemId]; })
            .map(function (b) { return sentence(b, catalog.byId[b.stemId]); })
        };
      })
    };
  }

  function paragraphText(par) { return par.sentences.map(piecesText).join(' '); }

  // Plain text used by Copy, Download, and (piece for piece) the preview.
  function essayText(m) {
    var paras = m.paragraphs.map(paragraphText).filter(function (s) { return s !== ''; });
    return [m.title.text].concat(paras).join('\n\n') + '\n';
  }

  function countBlanks(m) {
    var n = m.title.kind === 'blank' ? 1 : 0;
    m.paragraphs.forEach(function (p) {
      p.sentences.forEach(function (s) { s.forEach(function (x) { if (x.kind === 'blank') n++; }); });
    });
    return n;
  }

  // Words in stems and filled slots; placeholders and the title are not counted.
  function wordCount(m) {
    var n = 0;
    m.paragraphs.forEach(function (p) {
      p.sentences.forEach(function (s) {
        var text = s.map(function (x) { return x.kind === 'blank' ? ' ' : x.text; }).join('');
        var words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
        n += words ? words.length : 0;
      });
    });
    return n;
  }

  // One item per category that has a "check" label.
  function checklist(essay, catalog) {
    var done = Object.create(null);
    var needsSource = false;
    essay.paragraphs.forEach(function (p) {
      if (p.mode === 'text') {
        if (p.text.trim()) (p.cats || []).forEach(function (c) { done[c] = true; });
        return;
      }
      p.blocks.forEach(function (b) {
        var stem = catalog.byId[b.stemId];
        if (!stem || !stem.slotOrder.length) return;
        var filled = stem.slotOrder.every(function (k) { return (b.values[k] || '').trim() !== ''; });
        if (stem.category === 'evidence') {
          var src = stem.slotOrder.filter(function (k) { return stem.slots[k].isSource; });
          var srcOk = src.length > 0 && src.every(function (k) { return b.values[k].trim() !== ''; });
          if (!srcOk && src.length) needsSource = true;
          filled = filled && srcOk;
        }
        if (filled) done[stem.category] = true;
      });
    });
    return catalog.categories
      .filter(function (c) { return c.check; })
      .map(function (c) {
        return { id: c.id, label: c.check, done: !!done[c.id], needsSource: c.id === 'evidence' && !done[c.id] && needsSource };
      });
  }

  // Paragraphs that have any writing in them.
  function paragraphCount(m) {
    return m.paragraphs.filter(function (p) { return p.sentences.length > 0; }).length;
  }

  // Stem categories used in a paragraph (kept when it turns into free text).
  function paragraphCats(paragraph, catalog) {
    if (paragraph.mode === 'text') return (paragraph.cats || []).slice();
    var seen = [];
    paragraph.blocks.forEach(function (b) {
      var st = catalog.byId[b.stemId];
      if (st && seen.indexOf(st.category) < 0) seen.push(st.category);
    });
    return seen;
  }

  // A teacher's word and paragraph targets -> one item each:
  // { id: 'words' | 'paragraphs', count, min, max, ok, state: 'under' | 'over' | 'ok' }.
  function requirements(m, req) {
    var items = [];
    function item(id, count, min, max) {
      if (min == null && max == null) return;
      var state = min != null && count < min ? 'under' : max != null && count > max ? 'over' : 'ok';
      items.push({ id: id, count: count, min: min == null ? null : min, max: max == null ? null : max, ok: state === 'ok', state: state });
    }
    if (req) {
      item('words', wordCount(m), req.min_words, req.max_words);
      item('paragraphs', paragraphCount(m), req.min_paragraphs, req.max_paragraphs);
    }
    return items;
  }

  SB.catalog = { build: buildCatalog, parseStem: parseStem };
  SB.compose = {
    sentence: sentence,
    cleanPieces: cleanPieces,
    piecesText: piecesText,
    model: model,
    paragraphText: paragraphText,
    essayText: essayText,
    countBlanks: countBlanks,
    wordCount: wordCount,
    paragraphCount: paragraphCount,
    paragraphCats: paragraphCats,
    requirements: requirements,
    checklist: checklist
  };
})(typeof window !== 'undefined' ? window : globalThis);
