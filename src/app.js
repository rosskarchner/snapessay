/*
  App: the essay editor. Renderer, input controller (pointer, touch, keyboard),
  exporter, and wiring between the store and where the essay is saved:
  this browser (storage.js, "Try it" mode) or the student's account
  (a persist adapter from views.js, which calls backend.js).
  views.js opens it with SB.editor.open({ essay, persist, ... }).
*/
(function () {
  'use strict';
  const SB = window.SB;
  const S = window.SB_STRINGS;
  const ops = SB.ops;
  const compose = SB.compose;
  const storage = SB.storage;
  const catalog = SB.catalog.build(window.STEM_CATEGORIES || [], window.STEMS || []);
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';

  let store;
  // Where the essay is saved:
  //   { kind: 'local' }                                   this browser (storage.js)
  //   { kind: 'cloud', save(essay) -> Promise<{ status: 'ok' | 'error' | 'locked', savedAt }> }
  //   { kind: 'none' }                                    read-only views
  let persist = { kind: 'local' };
  const session = {
    ui: { category: catalog.categories[0] && catalog.categories[0].id, dragging: null, sheetOpen: false },
    storage: 'ok',      // 'ok' | 'off' | 'full' (local) | 'error' | 'locked' (cloud)
    savedAt: null,
    saving: false,
    dirty: false,
    conflict: null,     // { kind, essay } while another tab's change waits for a choice
    lastChecklist: null,
    readOnly: false,
    allowFree: true,
    assignment: null,   // { title, instructions, min_words, ... } when the essay is for an assignment
    meta: null          // { status, teacherNote, studentName, teacherName, submittedAt }
  };

  // ------------------------------------------------------------------ helpers
  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    (children || []).forEach((c) => {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  const ICONS = {
    circle: '<circle cx="12" cy="12" r="9"/>',
    square: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/>',
    triangle: '<path d="M12 3l10 18H2z"/>',
    diamond: '<path d="M12 2l10 10-10 10L2 12z"/>',
    arrow: '<path d="M3 9h10V4l9 8-9 8v-5H3z"/>',
    hexagon: '<path d="M7 3h10l5 9-5 9H7l-5-9z"/>',
    up: '<path d="M12 4l-7 7h4.5v9h5v-9H19z"/>',
    down: '<path d="M12 20l7-7h-4.5V4h-5v9H5z"/>',
    copy: '<path d="M8 3h11a2 2 0 012 2v11h-2.5V5.5H8zM3 8a2 2 0 012-2h10a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2zm2.5.5v11h9v-11z"/>',
    trash: '<path d="M9 3h6l1 2h4v2.5H4V5h4zM5.5 9h13l-1 11.2a2 2 0 01-2 1.8h-7a2 2 0 01-2-1.8zm3.5 2v8h2v-8zm4 0v8h2v-8z"/>',
    plus: '<path d="M10.75 4h2.5v6.75H20v2.5h-6.75V20h-2.5v-6.75H4v-2.5h6.75z"/>',
    x: '<path d="M6.3 4.5L12 10.2l5.7-5.7 1.8 1.8-5.7 5.7 5.7 5.7-1.8 1.8-5.7-5.7-5.7 5.7-1.8-1.8 5.7-5.7-5.7-5.7z"/>',
    grip: '<circle cx="9" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="19" r="2"/><circle cx="15" cy="19" r="2"/>',
    undo: '<path d="M8 5V1L2 7l6 6V9h6a5 5 0 010 10H7v3h7a8 8 0 000-16z"/>',
    redo: '<path d="M16 5V1l6 6-6 6V9h-6a5 5 0 000 10h7v3h-7a8 8 0 010-16z"/>',
    check: '<path d="M9.5 16.2l-4.2-4.2-1.8 1.8 6 6L21 8.3l-1.8-1.8z"/>',
    flag: '<path d="M5 2h2.5v1.2C9.8 2.4 12 3 14 4s3.8 1.2 6 .3V14c-2.5 1-4.5.7-6.5-.3S9.8 12.4 7.5 13.3V22H5z"/>',
    alert: '<path d="M11 6h2.5v8H11zm0 10h2.5v2.5H11z"/>',
    print: '<path d="M6 2h12v5H6zM3 8h18a1 1 0 011 1v8h-4v5H6v-5H2V9a1 1 0 011-1zm5.5 8v3.5h7V16z"/>',
    download: '<path d="M10.75 3h2.5v9l3.5-3.5 1.8 1.8L12 16.8l-6.55-6.5 1.8-1.8 3.5 3.5zM4 18.5h16V21H4z"/>',
    pencil: '<path d="M14.6 4.2l5.2 5.2L9 20.2H3.8V15zm2-2a1.8 1.8 0 012.5 0l2.7 2.7a1.8 1.8 0 010 2.5l-.9.9-5.2-5.2z"/>',
    pentagon: '<path d="M12 2.5l9.5 6.9-3.6 11.1H6.1L2.5 9.4z"/>',
    lock: '<path d="M7 10V7a5 5 0 0110 0v3h1.5a1 1 0 011 1v10a1 1 0 01-1 1h-13a1 1 0 01-1-1V11a1 1 0 011-1zm2.5 0h5V7a2.5 2.5 0 00-5 0z"/>',
    speaker: '<path d="M3 9h4l5-4v14l-5-4H3zm12.5-1.5a6 6 0 010 9l-1.7-1.8a3.5 3.5 0 000-5.4zM17.9 4a10 10 0 010 16l-1.7-1.8a7.5 7.5 0 000-12.4z"/>'
  };

  function icon(name, cls) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  function catIcon(catId) {
    const c = catalog.catById[catId];
    return icon((c && c.shape) || 'circle', 'cat-shape');
  }

  let liveTimer = null;
  function announce(msg) {
    const live = $('live');
    clearTimeout(liveTimer);
    live.textContent = '';
    liveTimer = setTimeout(() => { live.textContent = msg; }, 50);
  }

  function paragraphNames(essay) {
    const bodies = essay.paragraphs.filter((p) => p.kind === 'body').length;
    let b = 0;
    return essay.paragraphs.map((p) => {
      if (p.kind === 'intro') return S.intro;
      if (p.kind === 'conclusion') return S.conclusion;
      b++;
      return bodies > 1 ? S.bodyN(b) : S.body;
    });
  }

  function slotSize(value, label) { return Math.max(5, Math.min(60, Math.ceil(Math.max(value.length, label.length) * 1.15) + 1)); }

  // Builds a block's sentence. Punctuation right after a slot stays on the
  // slot's line so "?" or "." never wraps alone.
  function buildFace(stem, makeSlot) {
    const face = h('span', { class: 'block-face' });
    let pendingSlot = null;
    stem.segments.forEach((s) => {
      if (s.t === 'slot') { pendingSlot = makeSlot(s.key); face.appendChild(pendingSlot); return; }
      let text = s.text;
      if (pendingSlot) {
        const m = text.match(/^[^\s\p{L}\p{N}]+/u);
        if (m) {
          const wrap = h('span', { class: 'nowrap' });
          face.replaceChild(wrap, pendingSlot);
          wrap.appendChild(pendingSlot);
          wrap.appendChild(h('span', { class: 'words', text: m[0] }));
          text = text.slice(m[0].length);
        }
      }
      pendingSlot = null;
      if (text) face.appendChild(h('span', { class: 'words', text }));
    });
    return face;
  }

  // The stem's words as they appear on its button (blanks are empty pills).
  function stemVisibleText(stem) {
    return stem.segments.map((s) => (s.t === 'text' ? s.text : ' ')).join('').replace(/\s+([,.?!;:"])/g, '$1').replace(/\s+/g, ' ').trim();
  }

  function stemTextWithLabels(stem) {
    return stem.segments.map((s) => (s.t === 'text' ? s.text : '[' + stem.slots[s.key].label + ']')).join('');
  }

  function blockLabel(block, stem, i, n) {
    const parts = [];
    stem.segments.forEach((s) => {
      if (s.t === 'text') {
        const t = s.text.trim();
        if (/[\p{L}\p{N}]/u.test(t)) parts.push(t);
      } else {
        const v = (block.values[s.key] || '').trim();
        parts.push(stem.slots[s.key].label + ', ' + (v || S.slotEmpty));
      }
    });
    return S.blockLabel(i, n, parts.join(', '));
  }

  // ------------------------------------------------------------------ strings
  function applyStrings() {
    document.documentElement.lang = S.lang || 'en';
    document.title = S.pageTitle;
    document.querySelectorAll('[data-str]').forEach((el) => { el.textContent = S[el.dataset.str]; });
    document.querySelectorAll('[data-str-label]').forEach((el) => el.setAttribute('aria-label', S[el.dataset.strLabel]));
    document.querySelectorAll('[data-str-title]').forEach((el) => el.setAttribute('title', S[el.dataset.strTitle]));
    document.querySelectorAll('[data-str-placeholder]').forEach((el) => el.setAttribute('placeholder', S[el.dataset.strPlaceholder]));
    document.querySelectorAll('[data-icon]').forEach((el) => el.appendChild(icon(el.dataset.icon)));
  }

  // ------------------------------------------------------------------ palette
  function renderPalette() {
    const cats = $('categories');
    cats.textContent = '';
    catalog.categories.forEach((c) => {
      const pressed = c.id === session.ui.category;
      cats.appendChild(h('button', {
        type: 'button',
        class: 'cat-btn cat-' + c.id + (pressed ? ' is-active' : ''),
        'aria-pressed': pressed ? 'true' : 'false',
        'aria-controls': 'flyout',
        onclick: () => selectCategory(c.id)
      }, [h('span', { class: 'cat-dot' }, [catIcon(c.id)]), h('span', { class: 'cat-name', text: c.label })]));
    });
    renderFlyout();
  }

  function selectCategory(id) {
    session.ui.category = id;
    session.ui.sheetOpen = true;
    renderPalette();
    document.body.classList.add('sheet-open');
  }

  function renderFlyout() {
    const c = catalog.catById[session.ui.category];
    if (!c) return;
    $('flyout-title').textContent = c.label;
    $('flyout-about').textContent = c.about || S.paletteHint;
    $('flyout').className = 'flyout cat-' + c.id;
    const list = $('stem-list');
    list.textContent = '';
    (catalog.byCategory[c.id] || []).forEach((stem) => {
      const face = buildFace(stem, () => h('span', { class: 'pill', 'aria-hidden': 'true' }));
      const btn = h('button', {
        type: 'button',
        class: 'stem block-shape cat-' + stem.category,
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        // The name matches the visible words (so voice control can say them);
        // the blanks' names come as the description.
        'aria-label': S.addStem(stemVisibleText(stem)),
        'aria-describedby': 'stem-desc-' + stem.id,
        'data-stem': stem.id
      }, [h('span', { class: 'grip', 'aria-hidden': 'true' }, [icon('grip')]), face]);
      const desc = h('span', { id: 'stem-desc-' + stem.id, hidden: true, text: S.stemBlanks(stem.slotOrder.map((k) => stem.slots[k].label)) });
      btn.addEventListener('click', () => { if (!consumeSuppressedClick()) openMenu(btn, stem.id); });
      btn.addEventListener('pointerdown', (e) => beginPointer(e, { type: 'stem', stemId: stem.id }, btn));
      list.appendChild(h('li', null, [btn, desc]));
    });
  }

  // ------------------------------------------------------------------ workspace
  function renderWorkspace(focusKeys) {
    const active = document.activeElement;
    const activeKey = active && active.dataset ? active.dataset.focus : null;
    const keys = focusKeys ? [].concat(focusKeys) : activeKey ? [activeKey] : [];
    const sel = !focusKeys && active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') ? [active.selectionStart, active.selectionEnd] : null;
    const essay = store.essay;
    const title = $('title');
    if (title.value !== essay.title) title.value = essay.title;

    const stacks = $('stacks');
    stacks.textContent = '';
    const names = paragraphNames(essay);
    const canAdd = essay.paragraphs.length < SB.LIMITS.paragraphs;
    essay.paragraphs.forEach((p, pi) => {
      stacks.appendChild(renderStack(p, pi, names, essay));
      const isLast = pi === essay.paragraphs.length - 1;
      if (canAdd && (!isLast || p.kind !== 'conclusion')) stacks.appendChild(renderGap(p, pi, names));
    });
    $('para-count').textContent = S.paragraphCount(essay.paragraphs.length);

    const hadFocusInStacks = activeKey && activeKey !== 'title' && !document.contains(active);
    if (keys.length && (focusKeys || hadFocusInStacks)) {
      for (const k of keys) {
        const el = k === 'title' ? title : stacks.querySelector('[data-focus="' + CSS.escape(k) + '"]');
        if (el && !el.disabled) {
          el.focus();
          if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ } }
          return;
        }
      }
      if (hadFocusInStacks) $('workspace').focus();
    }
  }

  function renderStack(p, pi, names, essay) {
    const name = names[pi];
    const hid = 'h-' + p.id;
    const free = ops.isFree(p);
    const hat = h('div', { class: 'hat kind-' + p.kind }, [
      icon('flag', 'hat-flag'),
      h('h3', { id: hid, text: S.paragraphName(pi + 1, name) }),
      free ? h('span', { class: 'hat-chip', text: S.freeChip }) : null,
      !free && session.allowFree
        ? h('button', {
          type: 'button', class: 'icon-btn hat-free', 'aria-label': S.writeFreely(name), title: S.writeFreely(name),
          'data-focus': p.id + ':free', onclick: () => writeFreely(p.id, name)
        }, [icon('pencil')])
        : null,
      free
        ? h('button', {
          type: 'button', class: 'btn outline small hat-blocks', 'aria-label': S.backToBlocks(name), title: S.backToBlocks(name),
          'data-focus': p.id + ':blocks', onclick: () => backToBlocks(p.id, name)
        }, [icon('grip'), h('span', { text: S.backToBlocksShort })])
        : null,
      p.kind === 'body' && essay.paragraphs.length > 1
        ? h('button', {
          type: 'button', class: 'icon-btn hat-remove', 'aria-label': S.removeParagraph(name), title: S.removeParagraph(name),
          'data-focus': p.id + ':remove', onclick: () => removeParagraph(p.id, name)
        }, [icon('x')])
        : null
    ]);
    if (free) {
      const ta = h('textarea', {
        class: 'free-text', rows: '4', maxlength: String(SB.LIMITS.freeText), autocomplete: 'off',
        'aria-labelledby': hid, 'aria-describedby': 'free-hint-' + p.id, placeholder: S.freePlaceholder,
        'data-focus': p.id + ':text', 'data-para': p.id
      });
      ta.value = p.text;
      return h('section', { class: 'stack is-free kind-' + p.kind, 'data-para': p.id, 'aria-labelledby': hid }, [
        hat, h('div', { class: 'free-wrap' }, [ta]), h('p', { class: 'hint free-hint', id: 'free-hint-' + p.id, text: S.freeHint })
      ]);
    }
    const ol = h('ol', { class: 'blocks', 'aria-labelledby': hid });
    const last = essay.paragraphs.length - 1;
    p.blocks.forEach((b, bi) => {
      const stem = catalog.byId[b.stemId];
      if (stem) ol.appendChild(renderBlock(b, stem, bi, p.blocks.length, pi === 0 && bi === 0, pi === last && bi === p.blocks.length - 1));
    });
    const dzText = p.blocks.length ? S.dropMore : (p.kind === 'body' ? S.dropEmptyAny : S.dropEmpty(name));
    const dz = h('div', { class: 'dropzone' + (p.blocks.length ? '' : ' is-empty'), 'data-focus': p.id + ':drop', tabindex: '-1', text: dzText });
    return h('section', { class: 'stack kind-' + p.kind, 'data-para': p.id, 'aria-labelledby': hid }, [hat, ol, dz]);
  }

  // "Add paragraph here" button in the gap after a paragraph.
  function renderGap(p, pi, names) {
    const label = S.addParagraphAfter(S.paragraphName(pi + 1, names[pi]));
    return h('div', { class: 'para-gap' }, [
      h('button', {
        type: 'button', class: 'btn outline small add-paragraph', 'aria-label': label, title: label,
        'data-focus': p.id + ':after', onclick: () => addParagraph(pi + 1)
      }, [icon('plus'), h('span', { text: S.addParagraph })])
    ]);
  }

  function toolBtn(name, label, disabled, blockId, fn) {
    return h('button', {
      type: 'button', class: 'icon-btn tool', 'aria-label': label, title: label, disabled: disabled,
      'data-focus': blockId + ':' + name, onclick: fn
    }, [icon(name)]);
  }

  function renderBlock(b, stem, bi, n, isFirst, isLast) {
    const body = h('div', {
      class: 'block-body', role: 'group', tabindex: '-1',
      'data-focus': b.id + ':group', 'aria-label': blockLabel(b, stem, bi + 1, n)
    });
    body.appendChild(h('span', { class: 'grip', 'aria-hidden': 'true', title: S.dragHint }, [icon('grip')]));
    const face = buildFace(stem, (key) => {
      const slot = stem.slots[key];
      const v = b.values[key] || '';
      const inp = h('input', {
        type: 'text', class: 'slot' + (v ? '' : ' is-empty') + (slot.isSource ? ' is-source' : ''),
        placeholder: slot.label, 'aria-label': slot.label, maxlength: String(SB.LIMITS.slot),
        autocomplete: 'off', size: String(slotSize(v, slot.label)),
        'data-focus': b.id + ':' + key, 'data-block': b.id, 'data-slot': key
      });
      inp.value = v;
      return inp;
    });
    body.appendChild(face);
    body.appendChild(h('span', { class: 'block-tools' }, [
      toolBtn('up', S.moveUp, isFirst, b.id, () => moveBy(b.id, -1)),
      toolBtn('down', S.moveDown, isLast, b.id, () => moveBy(b.id, 1)),
      toolBtn('copy', S.duplicate, false, b.id, () => duplicate(b.id)),
      toolBtn('trash', S.deleteBlock, false, b.id, () => removeBlock(b.id))
    ]));
    body.addEventListener('pointerdown', (e) => {
      if (e.target.closest('input, button')) return;
      beginPointer(e, { type: 'block', blockId: b.id }, body);
    });
    return h('li', { class: 'block block-shape cat-' + stem.category, 'data-block': b.id }, [body]);
  }

  // ------------------------------------------------------------------ side panel
  function renderSide() {
    const essay = store.essay;
    const m = compose.model(essay, catalog, S.titleBlank);
    const pv = $('preview');
    pv.textContent = '';
    const addPieces = (parent, pieces) => pieces.forEach((x) => {
      parent.appendChild(x.kind === 'blank' ? h('mark', { class: 'blank', text: x.text }) : document.createTextNode(x.text));
    });
    const titleEl = h('h3', { class: 'pv-title' });
    addPieces(titleEl, [m.title]);
    pv.appendChild(titleEl);
    let any = false;
    m.paragraphs.forEach((par, pi) => {
      if (!par.sentences.length) return;
      any = true;
      const pEl = h('p');
      if (par.free) {
        const span = h('span', { class: 'pv-sentence pv-free' });
        addPieces(span, par.sentences[0]);
        pEl.appendChild(span);
        pv.appendChild(pEl);
        return;
      }
      const blocks = essay.paragraphs[pi].blocks.filter((b) => catalog.byId[b.stemId]);
      par.sentences.forEach((s, si) => {
        if (si) pEl.appendChild(document.createTextNode(' '));
        const span = h('span', { class: 'pv-sentence cat-' + catalog.byId[blocks[si].stemId].category });
        addPieces(span, s);
        pEl.appendChild(span);
      });
      pv.appendChild(pEl);
    });
    if (!any) pv.appendChild(h('p', { class: 'pv-empty', text: S.previewEmpty }));
    $('wordcount').textContent = S.words(compose.wordCount(m));
    $('blanks').textContent = S.blanksLeft(compose.countBlanks(m));

    const items = compose.checklist(essay, catalog);
    const ul = $('checklist');
    ul.textContent = '';
    items.forEach((it) => {
      const state = it.done ? 'done' : it.needsSource ? 'warn' : 'todo';
      ul.appendChild(h('li', { class: 'check-item is-' + state + ' cat-' + it.id }, [
        h('span', { class: 'check-mark', 'aria-hidden': 'true' }, [it.done ? icon('check') : it.needsSource ? icon('alert') : null]),
        h('span', { class: 'check-label', text: it.label }),
        it.needsSource ? h('span', { class: 'muted', 'aria-hidden': 'true', text: ' ' + S.needsSource }) : null,
        h('span', { class: 'sr-only', text: ', ' + (it.done ? S.checkDone : it.needsSource ? S.checkNeedsSource : S.checkNotDone) })
      ]));
    });
    const firstOpen = items.find((it) => !it.done);
    const reqs = compose.requirements(m, session.assignment);
    const firstReq = reqs.find((r) => !r.ok);
    $('coach').textContent = !firstOpen ? (firstReq ? S.coachRequirement(firstReq) : S.coachDone)
      : firstOpen.needsSource ? S.coach.evidenceSource
      : (S.coach[firstOpen.id] || S.coachDone);
    renderAssignment(reqs);
    announceChecklist(items);
  }

  // The assignment card: the teacher's instructions, word and paragraph targets,
  // and where the essay stands (submitted, returned with a note).
  function renderAssignment(reqs) {
    const card = $('assignment-card');
    const a = session.assignment;
    card.hidden = !a;
    if (!a) return;
    $('assignment-title').textContent = a.title;
    const by = session.meta && session.meta.teacherName;
    $('assignment-by').textContent = by ? S.assignmentBy(by) : '';
    $('assignment-instructions').textContent = a.instructions || '';
    $('assignment-instructions').hidden = !a.instructions;
    const ul = $('requirements');
    ul.textContent = '';
    reqs.forEach((r) => {
      ul.appendChild(h('li', { class: 'check-item is-' + (r.ok ? 'done' : 'todo') + ' req-' + r.id }, [
        h('span', { class: 'check-mark', 'aria-hidden': 'true' }, [r.ok ? icon('check') : null]),
        h('span', { class: 'check-label', text: S.requirementLabel(r) }),
        h('span', { class: 'sr-only', text: ', ' + (r.ok ? S.checkDone : S.checkNotDone) })
      ]));
    });
    ul.hidden = !reqs.length;
    const meta = session.meta || {};
    const st = $('assignment-status');
    st.textContent = meta.status ? S.essayStatus(meta.status, meta.submittedAt && formatTime(meta.submittedAt)) : '';
    st.className = 'assignment-status status-' + (meta.status || 'draft');
    const note = $('teacher-note');
    note.hidden = !meta.teacherNote;
    $('teacher-note-text').textContent = meta.teacherNote || '';
  }

  let checkTimer = null;
  function announceChecklist(items) {
    const prev = session.lastChecklist;
    session.lastChecklist = items;
    if (!prev) return;
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      const now = session.lastChecklist;
      const changes = now.filter((it) => {
        const before = prev.find((p) => p.id === it.id);
        return before && before.done !== it.done;
      });
      if (changes.length) $('live-check').textContent = changes.map((c) => S.announceCheck(c.label, c.done)).join(' ');
    }, 1200);
  }

  function renderToolbar() {
    $('undo').disabled = session.readOnly || !store.canUndo();
    $('redo').disabled = session.readOnly || !store.canRedo();
  }

  function formatTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString() + ' ' + t;
  }

  function renderStatus() {
    const el = $('status');
    el.textContent = '';
    if (persist.kind === 'none' || session.storage === 'locked') {
      el.classList.remove('is-warn');
      el.appendChild(icon('lock'));
      el.appendChild(document.createTextNode(' ' + (session.meta && session.meta.studentName && persist.kind === 'none'
        ? S.statusViewing(session.meta.studentName) : S.statusLocked)));
      return;
    }
    if (persist.kind === 'demo') {
      el.classList.remove('is-warn');
      el.appendChild(h('strong', { text: S.statusDemo }));
      el.appendChild(document.createTextNode(' · ' + S.statusDemoNote));
      return;
    }
    const bad = session.storage !== 'ok';
    el.classList.toggle('is-warn', bad);
    if (bad) {
      el.appendChild(icon('alert'));
      el.appendChild(document.createTextNode(persist.kind === 'cloud' ? S.statusCloudNotSaved : S.statusNotSaved));
      return;
    }
    if (persist.kind === 'cloud') {
      el.appendChild(h('strong', { text: S.statusCloudSaved }));
      el.appendChild(document.createTextNode(' · ' + (session.saving ? S.statusSaving
        : session.savedAt ? S.statusSavedAt(formatTime(session.savedAt)) : S.statusNotYet)));
      return;
    }
    el.appendChild(h('strong', { text: S.statusSaved }));
    el.appendChild(document.createTextNode(' · ' + (session.savedAt ? S.statusSavedAt(formatTime(session.savedAt)) : S.statusNotYet)));
  }

  function renderAll(focusKeys) {
    renderWorkspace(focusKeys);
    renderSide();
    renderToolbar();
    renderStatus();
    fitPalette();
  }

  // ------------------------------------------------------------------ changes
  function afterChange(opts) {
    opts = opts || {};
    if (opts.structural !== false) renderWorkspace(opts.focus);
    else $('para-count').textContent = S.paragraphCount(store.essay.paragraphs.length);
    renderSide();
    renderToolbar();
    session.dirty = true;
    scheduleSave();
  }

  function apply(fn, opts) {
    if (session.readOnly) return false;
    const changed = store.update(fn, opts && opts.coalesce ? { coalesce: opts.coalesce } : null);
    if (changed) afterChange(opts);
    return changed;
  }

  function paraName(paraId) {
    const essay = store.essay;
    const i = essay.paragraphs.findIndex((p) => p.id === paraId);
    return paragraphNames(essay)[i] || '';
  }

  function addStem(stemId, paraId, index, focus) {
    const stem = catalog.byId[stemId];
    const id = store.newId('b');
    const focusKeys = focus ? [stem.slotOrder.length ? id + ':' + stem.slotOrder[0] : id + ':group'] : null;
    if (apply((e) => ops.addBlock(e, paraId, id, stem, index), { focus: focusKeys })) announce(S.announceAdded(paraName(paraId)));
  }

  function announceMove(blockId) {
    const f = ops.find(store.essay, blockId);
    if (!f) return;
    const p = store.essay.paragraphs[f.pi];
    announce(S.announceMoved(f.bi + 1, p.blocks.length, paragraphNames(store.essay)[f.pi]));
  }

  function moveBy(blockId, delta) {
    const name = delta < 0 ? 'up' : 'down';
    if (apply((e) => ops.moveBlockBy(e, blockId, delta), { focus: [blockId + ':' + name, blockId + ':' + (delta < 0 ? 'down' : 'up'), blockId + ':group'] })) announceMove(blockId);
  }

  function duplicate(blockId) {
    const id = store.newId('b');
    if (apply((e) => ops.duplicateBlock(e, blockId, id), { focus: [blockId + ':copy'] })) announce(S.announceDuplicated);
  }

  function removeBlock(blockId) {
    const essay = store.essay;
    const f = ops.find(essay, blockId);
    if (!f) return;
    const blocks = essay.paragraphs[f.pi].blocks;
    const next = blocks[f.bi + 1] || blocks[f.bi - 1];
    const focus = next ? [next.id + ':trash'] : [essay.paragraphs[f.pi].id + ':drop'];
    if (apply((e) => ops.deleteBlock(e, blockId), { focus })) announce(S.announceDeleted);
  }

  function addParagraph(index) {
    const id = store.newId('p');
    if (apply((e) => ops.addParagraph(e, id, index), { focus: [id + ':drop'] })) announce(S.announceParagraphAdded(paraName(id)));
  }

  function removeParagraph(paraId, name) {
    const essay = store.essay;
    const i = essay.paragraphs.findIndex((p) => p.id === paraId);
    const neighbor = essay.paragraphs[i + 1] || essay.paragraphs[i - 1];
    const focus = neighbor ? [neighbor.id + ':remove', neighbor.id + ':after', neighbor.id + ':drop'] : null;
    if (apply((e) => ops.removeParagraph(e, paraId), { focus })) {
      announce(S.announceParagraphRemoved(name));
    }
  }

  function doUndo() {
    store.breakCoalesce();
    if (store.undo()) { afterChange({}); announce(S.announceUndo); } else announce(S.announceNothingToUndo);
  }

  function doRedo() {
    store.breakCoalesce();
    if (store.redo()) { afterChange({}); announce(S.announceRedo); } else announce(S.announceNothingToRedo);
  }

  // ------------------------------------------------------------------ free writing
  function writeFreely(paraId, name) {
    const essay = store.essay;
    const pi = essay.paragraphs.findIndex((p) => p.id === paraId);
    if (pi < 0) return;
    const m = compose.model(essay, catalog, S.titleBlank);
    const text = compose.paragraphText(m.paragraphs[pi]);
    const cats = compose.paragraphCats(essay.paragraphs[pi], catalog);
    if (apply((es) => ops.toFreeText(es, paraId, text, cats), { focus: paraId + ':text' })) announce(S.announceFreeText(name));
  }

  function backToBlocks(paraId, name) {
    store.breakCoalesce();
    if (apply((es) => ops.toBlocks(es, paraId), { focus: [paraId + ':free', paraId + ':drop'] })) announce(S.announceBackToBlocks(name));
  }

  function onFreeTextInput(ta) {
    const clean = ops.cleanParagraph(ta.value);
    if (clean !== ta.value) {
      const pos = Math.min(ta.selectionStart || 0, clean.length);
      ta.value = clean;
      ta.setSelectionRange(pos, pos);
    }
    const paraId = ta.dataset.para;
    apply((e) => ops.setParagraphText(e, paraId, clean), { structural: false, coalesce: 'text:' + paraId });
  }

  // ------------------------------------------------------------------ slots & title
  function onSlotInput(inp) {
    const clean = ops.cleanText(inp.value, SB.LIMITS.slot);
    if (clean !== inp.value) inp.value = clean;
    const blockId = inp.dataset.block;
    const key = inp.dataset.slot;
    apply((e) => ops.setSlot(e, blockId, key, clean), { structural: false, coalesce: 'slot:' + blockId + ':' + key });
    const f = ops.find(store.essay, blockId);
    if (!f) return;
    const stem = catalog.byId[f.block.stemId];
    inp.size = slotSize(clean, stem.slots[key].label);
    inp.classList.toggle('is-empty', !clean);
    const group = inp.closest('.block-body');
    if (group) group.setAttribute('aria-label', blockLabel(f.block, stem, f.bi + 1, store.essay.paragraphs[f.pi].blocks.length));
  }

  // Paste as plain text: no formatting, no line breaks, at most the field's limit.
  function onPaste(e) {
    const inp = e.target;
    if (!(inp instanceof HTMLInputElement) || !e.clipboardData) return;
    e.preventDefault();
    const max = inp.maxLength > 0 ? inp.maxLength : SB.LIMITS.slot;
    let text = ops.cleanText(e.clipboardData.getData('text/plain'), 100000).replace(/\s+/g, ' ');
    const start = inp.selectionStart || 0;
    const end = inp.selectionEnd || 0;
    const room = max - (inp.value.length - (end - start));
    text = text.slice(0, Math.max(0, room));
    inp.setRangeText(text, start, end, 'end');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ------------------------------------------------------------------ add menu
  let menuAnchor = null;
  function openMenu(anchor, stemId) {
    closeMenu(false);
    const menu = $('menu');
    menu.textContent = '';
    menu.setAttribute('aria-label', S.addToMenu);
    menu.appendChild(h('p', { class: 'menu-title', 'aria-hidden': 'true', text: S.addToMenu }));
    const essay = store.essay;
    const names = paragraphNames(essay);
    const targets = essay.paragraphs.filter((p) => !ops.isFree(p));
    if (!targets.length) { announce(S.announceNoBlockParagraphs); return; }
    essay.paragraphs.forEach((p, i) => {
      if (ops.isFree(p)) return;
      menu.appendChild(h('button', {
        type: 'button', role: 'menuitem', tabindex: '-1', class: 'menu-item kind-' + p.kind,
        text: S.paragraphName(i + 1, names[i]),
        onclick: () => { closeMenu(false); addStem(stemId, p.id, null, true); }
      }));
    });
    menu.hidden = false;
    menuAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    const r = anchor.getBoundingClientRect();
    const mh = menu.offsetHeight;
    const mw = menu.offsetWidth;
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8));
    menu.style.top = top + 'px';
    menu.style.left = left + 'px';
    menu.querySelector('[role=menuitem]').focus();
  }

  function closeMenu(returnFocus) {
    const menu = $('menu');
    if (menu.hidden) return;
    menu.hidden = true;
    if (menuAnchor) {
      menuAnchor.setAttribute('aria-expanded', 'false');
      if (returnFocus && document.contains(menuAnchor)) menuAnchor.focus();
    }
    menuAnchor = null;
  }

  function onMenuKey(e) {
    const items = Array.from($('menu').querySelectorAll('[role=menuitem]'));
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    else if (e.key === 'Tab') { closeMenu(true); e.preventDefault(); }
  }

  // ------------------------------------------------------------------ drag & drop
  const SNAP = 24;
  let drag = null;
  let suppressClick = false;

  function consumeSuppressedClick() {
    if (!suppressClick) return false;
    suppressClick = false;
    return true;
  }

  function beginPointer(e, payload, sourceEl) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = {
      payload, sourceEl, pointerId: e.pointerId, touch: e.pointerType !== 'mouse',
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false, timer: null, target: null
    };
    if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.active) activateDrag(); }, 150);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
  }

  function stopTracking() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    if (drag && drag.timer) clearTimeout(drag.timer);
  }

  function activateDrag() {
    const d = drag;
    d.active = true;
    closeMenu(false);
    const r = d.sourceEl.getBoundingClientRect();
    d.offX = d.startX - r.left;
    d.offY = d.startY - r.top;
    const shapeEl = d.sourceEl.closest('.block-shape') || d.sourceEl;
    const ghost = shapeEl.cloneNode(true);
    ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    ghost.querySelectorAll('[data-focus], [tabindex], input, button').forEach((n) => {
      n.removeAttribute('data-focus');
      n.setAttribute('tabindex', '-1');
    });
    ghost.classList.add('drag-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.width = r.width + 'px';
    document.body.appendChild(ghost);
    d.ghost = ghost;
    shapeEl.classList.add('drag-source');
    d.shapeEl = shapeEl;
    document.body.classList.add('is-dragging');
    if (document.body.classList.contains('sheet-open') && window.matchMedia('(max-width: 699px)').matches) {
      document.body.classList.remove('sheet-open');
    }
    session.ui.dragging = d.payload;
    moveGhost();
    autoScrollLoop();
  }

  function moveGhost() {
    const d = drag;
    d.ghost.style.left = (d.x - d.offX) + 'px';
    d.ghost.style.top = (d.y - d.offY) + 'px';
    d.target = findDrop(d.x, d.y);
    const line = $('drop-line');
    if (d.target) {
      line.hidden = false;
      line.style.left = d.target.left + 'px';
      line.style.width = d.target.width + 'px';
      line.style.top = (d.target.lineY - 3) + 'px';
    } else line.hidden = true;
  }

  function autoScrollLoop() {
    if (!drag || !drag.active) return;
    const edge = 56;
    const y = drag.y;
    let dy = 0;
    if (y < edge) dy = -Math.ceil((edge - y) / 4);
    else if (y > window.innerHeight - edge) dy = Math.ceil((y - (window.innerHeight - edge)) / 4);
    if (dy) {
      const canvas = document.querySelector('.workspace-canvas');
      if (canvas && canvas.scrollHeight > canvas.clientHeight) canvas.scrollTop += dy;
      window.scrollBy(0, dy);
      moveGhost();
    }
    requestAnimationFrame(autoScrollLoop);
  }

  // Snap rule: within 24 px of a stack's bottom, or between two of its blocks.
  function findDrop(x, y) {
    const stacks = document.querySelectorAll('#stacks .stack');
    for (const st of stacks) {
      if (st.classList.contains('is-free')) continue;
      const sr = st.getBoundingClientRect();
      if (x < sr.left - SNAP || x > sr.right + SNAP) continue;
      const lis = Array.from(st.querySelectorAll('.blocks > li'));
      const dz = st.querySelector('.dropzone').getBoundingClientRect();
      const hat = st.querySelector('.hat').getBoundingClientRect();
      const base = { paraId: st.dataset.para, left: sr.left, width: sr.width };
      if (!lis.length) {
        if (y >= hat.top && y <= dz.bottom + SNAP) return Object.assign(base, { index: 0, lineY: hat.bottom });
        continue;
      }
      const lastBottom = lis[lis.length - 1].getBoundingClientRect().bottom;
      if (y < hat.top || y > Math.max(lastBottom + SNAP, dz.bottom)) continue;
      let index = 0;
      for (const li of lis) {
        const r = li.getBoundingClientRect();
        if (y > r.top + r.height / 2) index++;
      }
      const lineY = index === 0 ? lis[0].getBoundingClientRect().top : lis[index - 1].getBoundingClientRect().bottom;
      return Object.assign(base, { index, lineY });
    }
    return null;
  }

  function onPointerMove(e) {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const dist = Math.hypot(d.x - d.startX, d.y - d.startY);
    if (!d.active) {
      if (d.touch) { if (dist > 10) { stopTracking(); drag = null; } }
      else if (dist > 5) activateDrag();
      return;
    }
    e.preventDefault();
    moveGhost();
  }

  function endDrag() {
    const d = drag;
    stopTracking();
    if (d && d.active) {
      d.ghost.remove();
      if (d.shapeEl) d.shapeEl.classList.remove('drag-source');
      document.body.classList.remove('is-dragging');
      $('drop-line').hidden = true;
      session.ui.dragging = null;
    }
    drag = null;
    return d;
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const wasActive = drag.active;
    if (wasActive) moveGhost();
    const d = endDrag();
    if (!wasActive) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    const t = d.target;
    if (!t) { announce(S.announceDropCancelled); return; }
    if (d.payload.type === 'stem') addStem(d.payload.stemId, t.paraId, t.index, false);
    else if (apply((es) => ops.moveBlock(es, d.payload.blockId, t.paraId, t.index))) announceMove(d.payload.blockId);
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    endDrag();
  }

  function cancelDrag() {
    if (!drag) return false;
    const was = drag.active;
    endDrag();
    if (was) announce(S.announceDropCancelled);
    return was;
  }

  // ------------------------------------------------------------------ saving
  let saveTimer = null;
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!session.dirty || session.conflict || session.readOnly) return;
    if (persist.kind === 'cloud') { cloudSave(); return; }
    if (persist.kind === 'demo') { persist.save(); session.dirty = false; return; }
    if (persist.kind !== 'local') return;
    const res = storage.save(store.essay);
    const before = session.storage;
    if (res.status === 'ok') {
      session.storage = 'ok';
      session.savedAt = res.savedAt;
      session.dirty = false;
    } else {
      session.storage = res.status;
      if (before === 'ok') announce(S.announceSaveFailed);
    }
    renderStatus();
  }

  // One save at a time; edits made while it runs are saved right after it.
  let inflight = null;
  let saveAgain = false;
  function cloudSave() {
    if (inflight) { saveAgain = true; return inflight; }
    const target = persist;
    const essay = store.essay;
    session.dirty = false;
    session.saving = true;
    renderStatus();
    inflight = Promise.resolve(target.save(essay)).catch(() => ({ status: 'error' })).then((res) => {
      inflight = null;
      if (target !== persist) return;   // the editor moved on to another essay
      session.saving = false;
      const before = session.storage;
      if (res.status === 'ok') {
        session.storage = 'ok';
        session.savedAt = res.savedAt || new Date().toISOString();
      } else {
        session.dirty = true;
        session.storage = res.status === 'locked' ? 'locked' : 'error';
        if (res.status === 'locked') setReadOnly(true);
        else {
          if (before === 'ok') announce(S.announceCloudSaveFailed);
          clearTimeout(saveTimer);
          saveTimer = setTimeout(saveNow, 5000);
        }
        saveAgain = false;
      }
      renderStatus();
      if (saveAgain) { saveAgain = false; if (session.dirty) cloudSave(); }
    });
    return inflight;
  }

  // Save anything pending; resolves true when everything is saved.
  async function flush() {
    if (!store) return true;
    if (persist.kind === 'cloud') {
      clearTimeout(saveTimer);
      if (inflight) await inflight;
      if (session.dirty && !session.readOnly) await cloudSave();
      return !session.dirty;
    }
    saveNow();
    return !session.dirty;
  }

  function onExternalChange(ev) {
    if (persist.kind !== 'local') return;
    session.conflict = ev;
    clearTimeout(saveTimer);
    $('conflict-text').textContent = ev.kind === 'deleted' ? S.conflictDeleted : S.conflictChanged;
    $('conflict').hidden = false;
    fitPalette();
    announce(S.announceConflict);
  }

  function resolveConflict(load) {
    const c = session.conflict;
    if (!c) return;
    session.conflict = null;
    $('conflict').hidden = true;
    if (load) {
      const next = c.essay || ops.blankEssay();
      store.breakCoalesce();
      if (store.load(next)) renderAll();
      session.savedAt = c.essay ? c.essay.savedAt : null;
      session.dirty = !c.essay && c.kind === 'invalid';
      renderStatus();
      announce(S.announceLoaded);
      if (session.dirty) scheduleSave();
    } else {
      session.dirty = true;
      saveNow();
      announce(S.announceKept);
    }
  }

  // ------------------------------------------------------------------ reset
  function openReset() {
    const dlg = $('reset-dialog');
    dlg.showModal();
    $('reset-cancel').focus();
  }

  function confirmReset() {
    $('reset-dialog').close();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    clearTimeout(saveTimer);
    const ok = storage.clear();
    store.reset(ops.blankEssay());
    session.savedAt = null;
    session.dirty = false;
    session.conflict = null;
    session.lastChecklist = null;
    $('conflict').hidden = true;
    if (ok && session.storage !== 'ok') session.storage = 'ok';
    renderAll();
    announce(S.announceDeletedEssay);
  }

  // ------------------------------------------------------------------ export
  function exportText() { return compose.essayText(compose.model(store.essay, catalog, S.titleBlank)); }
  function blanksNote() { return S.blanksLeft(compose.countBlanks(compose.model(store.essay, catalog, S.titleBlank))); }

  function copyEssay() {
    const text = exportText();
    const fallback = () => {
      const ta = $('copy-text');
      ta.value = text;
      $('copy-dialog').showModal();
      ta.focus();
      ta.select();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => announce(S.announceCopied + ' ' + blanksNote()), fallback);
    } else fallback();
  }

  function downloadEssay() {
    const text = exportText();
    const base = store.essay.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || S.defaultFilename;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = h('a', { href: url, download: base + '.txt', class: 'sr-only' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    announce(S.announceDownloaded + ' ' + blanksNote());
  }

  // Read aloud: on-device voices only. Hidden when there are none.
  function localVoices() {
    if (!('speechSynthesis' in window)) return [];
    return window.speechSynthesis.getVoices().filter((v) => v.localService);
  }

  function updateReadAloud() {
    $('read-aloud').hidden = localVoices().length === 0;
  }

  function toggleReadAloud() {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (synth.speaking) { synth.cancel(); return; }
    const voices = localVoices();
    if (!voices.length) { updateReadAloud(); return; }
    const m = compose.model(store.essay, catalog, S.titleBlank);
    const speak = (pieces) => pieces.map((p) => (p.kind === 'blank' ? ' ' + S.speakBlank + ' ' : p.text)).join('');
    const text = [speak([m.title])].concat(m.paragraphs.map((p) => p.sentences.map(speak).join(' ')).filter(Boolean)).join('. \n');
    const u = new SpeechSynthesisUtterance(text);
    const lang = (S.lang || 'en').toLowerCase();
    u.voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang) && v.default) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) || voices[0];
    u.lang = u.voice.lang;
    const label = $('read-aloud-label');
    u.onstart = () => { label.textContent = S.stopReading; };
    u.onend = u.onerror = () => { label.textContent = S.readAloud; };
    synth.speak(u);
  }

  // Keep the palette inside the visible window so its stem list scrolls
  // instead of running off the bottom (desktop and tablet layouts).
  let fitQueued = false;
  function fitPalette() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => {
      fitQueued = false;
      const pal = $('palette');
      if (!window.matchMedia('(min-width: 700px)').matches) { pal.style.removeProperty('--palette-h'); return; }
      const top = Math.max(12, pal.getBoundingClientRect().top);
      pal.style.setProperty('--palette-h', Math.max(240, window.innerHeight - top - 12) + 'px');
    });
  }

  // ------------------------------------------------------------------ wiring
  function bind() {
    $('title').addEventListener('input', (e) => {
      apply((es) => ops.setTitle(es, e.target.value), { structural: false, coalesce: 'title' });
    });
    $('title').addEventListener('blur', () => store.breakCoalesce());
    const stacks = $('stacks');
    stacks.addEventListener('input', (e) => {
      if (e.target.classList.contains('slot')) onSlotInput(e.target);
      else if (e.target.classList.contains('free-text')) onFreeTextInput(e.target);
    });
    stacks.addEventListener('focusout', (e) => { if (e.target.matches('.slot, .free-text')) store.breakCoalesce(); });
    document.addEventListener('paste', (e) => { if (e.target.matches && e.target.matches('input.slot, #title')) onPaste(e); });

    $('undo').addEventListener('click', doUndo);
    $('redo').addEventListener('click', doRedo);
    $('reset').addEventListener('click', openReset);
    $('copy').addEventListener('click', copyEssay);
    $('print').addEventListener('click', () => window.print());
    $('download').addEventListener('click', downloadEssay);
    $('read-aloud').addEventListener('click', toggleReadAloud);
    $('notice-dismiss').addEventListener('click', () => { $('notice').hidden = true; fitPalette(); });
    $('conflict-load').addEventListener('click', () => resolveConflict(true));
    $('conflict-keep').addEventListener('click', () => resolveConflict(false));
    $('flyout-close').addEventListener('click', () => { document.body.classList.remove('sheet-open'); });

    const resetDlg = $('reset-dialog');
    $('reset-confirm').addEventListener('click', confirmReset);
    $('reset-cancel').addEventListener('click', () => resetDlg.close());
    resetDlg.addEventListener('click', (e) => { if (e.target === resetDlg) resetDlg.close(); });
    resetDlg.addEventListener('close', () => $('reset').focus());
    const copyDlg = $('copy-dialog');
    $('copy-close').addEventListener('click', () => copyDlg.close());
    copyDlg.addEventListener('click', (e) => { if (e.target === copyDlg) copyDlg.close(); });
    copyDlg.addEventListener('close', () => $('copy').focus());

    $('menu').addEventListener('keydown', onMenuKey);
    document.addEventListener('pointerdown', (e) => {
      if (!$('menu').hidden && !e.target.closest('#menu') && e.target.closest('.stem') !== menuAnchor) closeMenu(false);
    });
    window.addEventListener('resize', () => { closeMenu(false); fitPalette(); });
    window.addEventListener('scroll', fitPalette, { passive: true });
    document.addEventListener('touchmove', (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', (e) => { if (drag) e.preventDefault(); });
    document.addEventListener('click', (e) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; } }, true);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (cancelDrag()) { e.preventDefault(); return; }
        if (!$('menu').hidden) { closeMenu(true); e.preventDefault(); return; }
      }
      if (document.querySelector('dialog[open]')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if ((k === 'z' && e.shiftKey) || (k === 'y' && !e.metaKey)) { e.preventDefault(); doRedo(); }
    });

    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && store) saveNow(); });
    window.addEventListener('pagehide', () => { if (store) saveNow(); });
    window.addEventListener('beforeunload', (e) => {
      if (!store || !document.body.classList.contains('view-editor')) return;
      saveNow();
      const unsaved = persist.kind === 'cloud'
        ? (session.dirty || session.saving)
        : persist.kind === 'local' && (session.storage !== 'ok' || (session.conflict && session.dirty));
      if (unsaved && ops.hasText(store.essay)) { e.preventDefault(); e.returnValue = ''; }
    });

    if ('speechSynthesis' in window) {
      updateReadAloud();
      window.speechSynthesis.addEventListener('voiceschanged', updateReadAloud);
    }
  }

  // ------------------------------------------------------------------ opening an essay
  function setReadOnly(on) {
    session.readOnly = !!on;
    document.body.classList.toggle('is-readonly', session.readOnly);
    ['palette', 'stacks'].forEach((id) => { $(id).inert = session.readOnly; });
    $('title').readOnly = session.readOnly;
    if (session.readOnly) { closeMenu(false); cancelDrag(); }
    renderToolbar();
  }

  let bound = false;
  let watching = false;

  // opts: { essay?, persist?, savedAt?, readOnly?, allowFree?, assignment?, meta? }
  // With no essay and a local persist, opens the essay saved in this browser.
  function open(opts) {
    opts = opts || {};
    if (!bound) { bind(); bound = true; }
    clearTimeout(saveTimer);
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    persist = opts.persist || { kind: 'local' };
    Object.assign(session, {
      storage: 'ok', savedAt: opts.savedAt || null, saving: false, dirty: false, conflict: null, lastChecklist: null,
      allowFree: opts.allowFree !== false, assignment: opts.assignment || null, meta: opts.meta || null
    });
    inflight = null;
    saveAgain = false;
    $('notice').hidden = true;
    $('conflict').hidden = true;
    let essay = opts.essay || ops.blankEssay();
    if (!opts.essay && persist.kind === 'local') {
      const loaded = storage.load(catalog);
      if (loaded.status === 'ok') {
        essay = loaded.essay;
        session.savedAt = loaded.essay.savedAt;
      } else if (loaded.status === 'invalid') {
        $('notice-text').textContent = S.noticeInvalid;
        $('notice').hidden = false;
      } else if (loaded.status === 'off') {
        session.storage = 'off';
      }
      if (!watching) { storage.watch(catalog, onExternalChange); watching = true; }
    }
    if (opts.notice) {
      $('notice-text').textContent = opts.notice;
      $('notice').hidden = false;
    }
    $('editor-heading').textContent = opts.heading || S.editorHeading;
    $('reset').hidden = persist.kind !== 'local';
    document.body.classList.toggle('is-local', persist.kind === 'local');
    if (store) store.reset(essay); else store = SB.createStore(essay);
    setReadOnly(!!opts.readOnly || persist.kind === 'none' || (opts.meta && opts.meta.status === 'submitted'));
    if (opts.meta && opts.meta.status === 'submitted' && persist.kind === 'cloud') session.storage = 'locked';
    renderPalette();
    renderAll();
    document.body.classList.add('is-ready');
  }

  function stats() {
    const essay = store.essay;
    const m = compose.model(essay, catalog, S.titleBlank);
    return {
      title: essay.title,
      doc: storage.toDoc(essay, null),
      wordCount: compose.wordCount(m),
      paragraphCount: compose.paragraphCount(m),
      requirements: compose.requirements(m, session.assignment),
      blanks: compose.countBlanks(m),
      text: compose.essayText(m)
    };
  }

  function setMeta(meta) {
    session.meta = Object.assign({}, session.meta || {}, meta);
    if (meta.status === 'submitted') { session.storage = 'locked'; setReadOnly(true); }
    else if (meta.status && session.storage === 'locked' && persist.kind === 'cloud') { session.storage = 'ok'; setReadOnly(false); }
    renderSide();
    renderStatus();
  }

  SB.editor = {
    catalog, open, flush, stats, setMeta, applyStrings,
    get essay() { return store ? store.essay : null; },
    validate: (doc) => storage.validate(doc, catalog),
    blankEssay: ops.blankEssay,
    blankDoc: () => storage.toDoc(ops.blankEssay(), null),
    ui: { h, icon, announce, formatTime }
  };
})();
