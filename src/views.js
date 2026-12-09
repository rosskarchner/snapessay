/*
  Views: the screens around the editor, and the router that picks one.
    #/                 welcome (signed out) · student or teacher home (signed in)
    #/try              the editor, saved only in this browser (no account)
    #/signin  #/signup
    #/join/CODE        join an assignment by its code
    #/essay/ID         a student's essay in the editor (a teacher reads it here too)
    #/assignments/new  #/assignment/ID  #/assignment/ID/edit
    #/demo             the sample class (teacher view; no account, nothing saved)
    #/demo/ID          a sample student's essay, as the teacher sees it
    #/demo/ID/student  the same essay as the student sees it (editable, not saved)
  All server calls go through SB.cloud (backend.js). The sample class never
  calls the server.
*/
(function () {
  'use strict';
  const SB = window.SB;
  const S = window.SB_STRINGS;
  const cloud = SB.cloud || { available: false };
  const editor = SB.editor;
  const { h, icon, announce, formatTime } = editor.ui;
  const $ = (id) => document.getElementById(id);

  const state = {
    user: null,
    profile: null,
    next: null,          // where to go after signing in
    flash: null,         // one-time message for the next screen
    route: '',
    essay: null,         // the essay row open in the editor (cloud or sample)
    demo: null,          // the sample class, once opened (in memory only)
    leaving: false
  };

  // ------------------------------------------------------------------ helpers
  function errText(error) {
    if (!error) return S.errors.generic;
    if (S.errors[error.code]) return S.errors[error.code];
    const m = /no_such_code|not_returnable/.exec(error.message || '');
    return m ? S.errors[m[0]] : S.errors.generic;
  }

  function go(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  function show(view) {
    document.body.classList.remove('view-loading', 'view-editor', 'view-screen');
    document.body.classList.add('view-' + view);
    $('editor').hidden = view !== 'editor';
    $('screen').hidden = view !== 'screen';
  }

  function screen(title, children, opts) {
    const sc = $('screen');
    sc.textContent = '';
    sc.className = 'screen' + (opts && opts.narrow ? ' is-narrow' : '');
    const h1 = h('h1', { tabindex: '-1', text: title });
    sc.appendChild(h1);
    if (state.flash && !(opts && opts.keepFlash)) {
      sc.appendChild(h('p', { class: 'flash', role: 'status', text: state.flash }));
      state.flash = null;
    }
    children.forEach((c) => { if (c) sc.appendChild(c); });
    show('screen');
    document.title = title + ' · ' + S.appName;
    window.scrollTo(0, 0);
    h1.focus({ preventScroll: true });
    return sc;
  }

  function loading() { screen(S.loading, [h('p', { class: 'muted', text: S.loading })], { keepFlash: true }); }

  function notFound() { screen(S.notFound, [h('p', null, [h('a', { href: '#/', class: 'btn outline', text: S.backToHome })])]); }

  function field(label, input, hint) {
    return h('label', { class: 'field' }, [h('span', { class: 'field-label', text: label }), input, hint ? h('span', { class: 'hint', text: hint }) : null]);
  }

  function formError() { return h('p', { class: 'form-error', role: 'alert', hidden: true }); }
  function setError(el, msg) { el.textContent = msg || ''; el.hidden = !msg; }

  // Disable a form's controls while a request runs.
  async function busy(form, fn) {
    const els = Array.from(form.querySelectorAll('input, button, textarea, select'));
    els.forEach((e) => { e.dataset.wasDisabled = e.disabled ? '1' : ''; e.disabled = true; });
    form.setAttribute('aria-busy', 'true');
    try { return await fn(); } finally {
      els.forEach((e) => { e.disabled = e.dataset.wasDisabled === '1'; });
      form.removeAttribute('aria-busy');
    }
  }

  function dateOnly(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function goalText(a) {
    const r = [];
    if (a.min_words != null || a.max_words != null) r.push(S.goalWords(a.min_words, a.max_words));
    if (a.min_paragraphs != null || a.max_paragraphs != null) r.push(S.goalParagraphs(a.min_paragraphs, a.max_paragraphs));
    return r.join(' · ');
  }

  function meetsGoals(a, e) {
    if (!e) return false;
    const inRange = (n, min, max) => (min == null || n >= min) && (max == null || n <= max);
    return inRange(e.word_count, a.min_words, a.max_words) && inRange(e.paragraph_count, a.min_paragraphs, a.max_paragraphs);
  }

  // ------------------------------------------------------------------ account bar
  function renderAccount() {
    const on = !!(state.user && state.profile);
    $('account').hidden = !on;
    if (on) $('account-name').textContent = state.profile.display_name;
  }

  async function loadSession() {
    if (!cloud.available) return;
    const u = await cloud.currentUser();
    state.user = u.data || null;
    state.profile = null;
    if (state.user) {
      const p = await cloud.myProfile();
      state.profile = p.data || null;
    }
    renderAccount();
  }

  async function signOut() {
    if (!(await leaveEditor())) return;
    await cloud.signOut();
    state.user = null;
    state.profile = null;
    renderAccount();
    go('#/');
  }

  // ------------------------------------------------------------------ editor
  function editorChrome(opts) {
    const back = $('nav-back');
    back.hidden = !opts.back;
    if (opts.back) {
      back.setAttribute('href', opts.back.href);
      $('nav-back-label').textContent = opts.back.label;
    }
    $('submit').hidden = !opts.submit;
    $('return-essay').hidden = !opts.returnable;
  }

  async function leaveEditor() {
    if (!document.body.classList.contains('view-editor') || !editor.essay) return true;
    const ok = await editor.flush();
    if (!ok && state.essay) { announce(S.statusCloudNotSaved); return false; }
    return true;
  }

  function openTry() {
    editorChrome({ back: cloud.available ? { href: '#/', label: S.backToWelcome } : null });
    state.essay = null;
    show('editor');
    editor.open({ persist: { kind: 'local' } });
    document.title = S.pageTitle;
  }

  function cloudPersist(id) {
    return {
      kind: 'cloud',
      save: async () => {
        const r = await cloud.saveEssay(id, editor.stats());
        if (r.error) return { status: 'error' };
        if (!r.data) return { status: 'locked' };
        return { status: 'ok', savedAt: r.data.updated_at };
      }
    };
  }

  async function openEssay(id) {
    loading();
    const r = await cloud.getEssay(id);
    if (r.error || !r.data) { notFound(); return; }
    const row = r.data;
    state.essay = row;
    const mine = row.owner_id === state.user.id;
    const a = row.assignments || null;
    let essay = editor.validate(row.doc);
    const notice = essay ? null : S.noticeInvalid;
    if (!essay) essay = editor.blankEssay();
    const meta = {
      status: a ? row.status : null,
      submittedAt: row.submitted_at,
      teacherNote: row.teacher_note,
      teacherName: a && a.profiles ? a.profiles.display_name : '',
      studentName: row.profiles ? row.profiles.display_name : ''
    };
    if (mine) {
      editorChrome({ back: { href: '#/', label: S.backToHome }, submit: !!a && row.status !== 'submitted' });
      show('editor');
      editor.open({
        essay, notice, savedAt: row.updated_at, assignment: a, meta,
        allowFree: !a || a.allow_free_text !== false,
        persist: notice ? { kind: 'none' } : cloudPersist(row.id)
      });
    } else {
      editorChrome({ back: a ? { href: '#/assignment/' + a.id, label: S.backToAssignment } : { href: '#/', label: S.backToHome }, returnable: row.status === 'submitted' });
      show('editor');
      editor.open({ essay, notice, assignment: a, meta, readOnly: true, persist: { kind: 'none' }, heading: S.statusViewing(meta.studentName) });
    }
    document.title = (row.title || S.untitled) + ' · ' + S.appName;
  }

  // ---- submit (student)
  function openSubmit() {
    const st = editor.stats();
    const issues = st.requirements.filter((r) => !r.ok).map((r) => S.requirementLabel(r));
    if (st.blanks) issues.push(S.submitIssueBlanks(st.blanks));
    $('submit-desc').textContent = issues.length ? S.submitNotReady : S.submitReady;
    const ul = $('submit-issues');
    ul.textContent = '';
    issues.forEach((t) => ul.appendChild(h('li', { text: t })));
    ul.hidden = !issues.length;
    $('submit-dialog').showModal();
    $('submit-cancel').focus();
  }

  async function confirmSubmit() {
    const dlg = $('submit-dialog');
    const row = state.essay;
    if (!row) { dlg.close(); return; }
    if (row.demo) {
      dlg.close();
      Object.assign(row, { status: 'submitted', submitted_at: new Date().toISOString(), doc: editor.stats().doc, updated_at: new Date().toISOString() });
      $('submit').hidden = true;
      editor.setMeta({ status: 'submitted', submittedAt: row.submitted_at });
      announce(S.announceSubmitted);
      return;
    }
    $('submit-confirm').disabled = true;
    await editor.flush();
    const r = await cloud.submitEssay(row.id, editor.stats());
    $('submit-confirm').disabled = false;
    dlg.close();
    if (r.error || !r.data) { announce(errText(r.error)); return; }
    row.status = 'submitted';
    row.submitted_at = r.data.submitted_at;
    $('submit').hidden = true;
    editor.setMeta({ status: 'submitted', submittedAt: r.data.submitted_at });
    announce(S.announceSubmitted);
  }

  // ---- return for revision (teacher)
  function openReturn() {
    $('return-note').value = '';
    $('return-dialog').showModal();
    $('return-note').focus();
  }

  async function confirmReturn() {
    const row = state.essay;
    const note = $('return-note').value;
    if (row.demo) {
      $('return-dialog').close();
      Object.assign(row, { status: 'returned', teacher_note: note.trim() || null, updated_at: new Date().toISOString() });
      $('return-essay').hidden = true;
      editor.setMeta({ status: 'returned', teacherNote: row.teacher_note });
      announce(S.returnConfirm);
      return;
    }
    $('return-confirm').disabled = true;
    const r = await cloud.returnEssay(row.id, note);
    $('return-confirm').disabled = false;
    $('return-dialog').close();
    if (r.error) { announce(errText(r.error)); return; }
    row.status = 'returned';
    $('return-essay').hidden = true;
    editor.setMeta({ status: 'returned', teacherNote: note.trim() || null });
    announce(S.returnConfirm);
  }

  // ------------------------------------------------------------------ welcome and sign-in
  function welcome() {
    screen(S.appName, [
      h('p', { class: 'lead', text: S.tagline }),
      h('div', { class: 'cta' }, [
        h('a', { href: '#/signup', class: 'btn primary big', text: S.signUp }),
        h('a', { href: '#/signin', class: 'btn outline big', text: S.signIn }),
        h('a', { href: '#/try', class: 'btn ghost big', text: S.tryIt })
      ]),
      h('p', { class: 'demo-cta' }, [
        h('a', { href: '#/demo', class: 'btn outline', text: S.demoOpen }),
        h('span', { class: 'muted', text: ' ' + S.demoOpenHint })
      ]),
      h('ul', { class: 'welcome-points' }, [
        h('li', { text: S.welcomeTeacher }), h('li', { text: S.welcomeStudent }), h('li', { text: S.welcomeTry })
      ])
    ]);
  }

  function authScreen(mode) {
    const signup = mode === 'signup';
    const err = formError();
    const email = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username', maxlength: '200' });
    const pass = h('input', { type: 'password', name: 'password', required: true, minlength: '8', autocomplete: signup ? 'new-password' : 'current-password', maxlength: '128' });
    const name = signup ? h('input', { type: 'text', name: 'name', required: true, maxlength: '80', autocomplete: 'name' }) : null;
    const roleBox = signup ? roleChooser(state.next && state.next.startsWith('#/join/') ? 'student' : null) : null;
    const form = h('form', { class: 'form card', novalidate: false }, [
      err,
      signup ? field(S.yourName, name) : null,
      roleBox,
      field(S.email, email),
      field(S.password, pass, signup ? S.passwordHint : null),
      h('button', { type: 'submit', class: 'btn primary big', text: signup ? S.signUp : S.signIn })
    ]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setError(err, '');
      await busy(form, async () => {
        const creds = { email: email.value.trim(), password: pass.value };
        if (signup) {
          const role = (form.querySelector('input[name=role]:checked') || {}).value;
          if (!role) { setError(err, S.iAm); return; }
          const r = await cloud.signUp(Object.assign({ name: name.value.trim() }, creds));
          if (r.error) { setError(err, errText(r.error)); return; }
          await loadSession();
          if (!state.user) {
            const si = await cloud.signIn(creds);
            if (si.error) { setError(err, errText(si.error)); return; }
            await loadSession();
          }
          const p = await cloud.createProfile(role, name.value.trim());
          if (p.error) { setError(err, errText(p.error)); return; }
          state.profile = p.data;
          renderAccount();
        } else {
          const r = await cloud.signIn(creds);
          if (r.error) { setError(err, errText(r.error)); return; }
          await loadSession();
        }
        const next = state.next || '#/';
        state.next = null;
        go(next);
      });
    });
    screen(signup ? S.signUp : S.signIn, [
      form,
      h('p', { class: 'switch' }, [h('a', { href: signup ? '#/signin' : '#/signup', text: signup ? S.haveAccount : S.needAccount })])
    ], { narrow: true });
  }

  function roleChooser(preset) {
    const opt = (value, label) => h('label', { class: 'choice' }, [
      h('input', { type: 'radio', name: 'role', value, required: true, checked: preset === value }), h('span', { text: label })
    ]);
    return h('fieldset', { class: 'field choices' }, [h('legend', { class: 'field-label', text: S.iAm }), opt('student', S.roleStudent), opt('teacher', S.roleTeacher)]);
  }

  function finishProfile() {
    const err = formError();
    const name = h('input', { type: 'text', required: true, maxlength: '80', value: (state.user && state.user.name) || '' });
    const form = h('form', { class: 'form card' }, [err, field(S.yourName, name), roleChooser(null),
      h('button', { type: 'submit', class: 'btn primary big', text: S.continue })]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await busy(form, async () => {
        const role = (form.querySelector('input[name=role]:checked') || {}).value;
        const p = await cloud.createProfile(role, name.value.trim());
        if (p.error) { setError(err, errText(p.error)); return; }
        state.profile = p.data;
        renderAccount();
        const next = state.next || '#/';
        state.next = null;
        go(next);
      });
    });
    screen(S.finishProfile, [h('p', { text: S.finishProfileBody }), form], { narrow: true });
  }

  // ------------------------------------------------------------------ student home
  async function studentHome() {
    loading();
    const [enr, ess] = await Promise.all([cloud.myEnrollments(state.user.id), cloud.myEssays(state.user.id)]);
    if (enr.error || ess.error) { screen(S.myAssignments, [h('p', { class: 'form-error', text: errText(enr.error || ess.error) })]); return; }
    const byAssignment = new Map(ess.data.filter((e) => e.assignment_id).map((e) => [e.assignment_id, e]));

    const err = formError();
    const code = h('input', { type: 'text', required: true, maxlength: '12', autocomplete: 'off', class: 'code-input', spellcheck: 'false', autocapitalize: 'characters' });
    const joinForm = h('form', { class: 'join-form' }, [field(S.joinLabel, code), h('button', { type: 'submit', class: 'btn primary', text: S.joinButton }), err]);
    joinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      busy(joinForm, () => joinByCode(code.value, err));
    });

    const assignments = h('ul', { class: 'rows' });
    enr.data.forEach((en) => {
      const a = en.assignments;
      if (!a) return;
      const e = byAssignment.get(a.id);
      const status = e ? e.status : 'none';
      const btn = e
        ? h('a', { href: '#/essay/' + e.id, class: 'btn ' + (status === 'submitted' ? 'outline' : 'primary'), text: status === 'submitted' ? S.view : S.continueWriting })
        : h('button', { type: 'button', class: 'btn primary', text: S.start, onclick: (ev) => startAssignment(a, ev.currentTarget) });
      assignments.appendChild(h('li', { class: 'row' }, [
        h('div', { class: 'row-main' }, [
          h('h3', { text: a.title }),
          h('p', { class: 'muted', text: [a.profiles && S.assignmentBy(a.profiles.display_name), a.due_at && S.dueOn(dateOnly(a.due_at)), goalText(a)].filter(Boolean).join(' · ') }),
          e && e.status === 'returned' && e.teacher_note ? h('p', { class: 'teacher-note small', text: e.teacher_note }) : null
        ]),
        h('span', { class: 'badge status-' + status, text: S.statusName[status] + (e ? ' · ' + e.word_count + ' words' : '') }),
        btn
      ]));
    });
    if (!enr.data.length) assignments.appendChild(h('li', { class: 'empty', text: S.noAssignmentsStudent }));

    const practice = h('ul', { class: 'rows' });
    ess.data.filter((e) => !e.assignment_id).forEach((e) => {
      practice.appendChild(h('li', { class: 'row' }, [
        h('div', { class: 'row-main' }, [h('h3', { text: e.title || S.untitled }), h('p', { class: 'muted', text: e.word_count + ' words · ' + formatTime(e.updated_at) })]),
        h('a', { href: '#/essay/' + e.id, class: 'btn outline', text: S.continueWriting }),
        h('button', { type: 'button', class: 'btn ghost small', text: S.deleteEssay, onclick: () => deletePractice(e.id) })
      ]));
    });
    if (!practice.children.length) practice.appendChild(h('li', { class: 'empty', text: S.noPractice }));

    screen(S.myAssignments, [
      h('section', { class: 'card join-card', 'aria-labelledby': 'join-h' }, [h('h2', { id: 'join-h', text: S.joinHeading }), joinForm]),
      assignments,
      h('div', { class: 'section-head' }, [
        h('h2', { text: S.myPractice }),
        h('button', { type: 'button', class: 'btn outline', text: S.newPractice, onclick: (ev) => newPractice(ev.currentTarget) })
      ]),
      practice
    ]);
  }

  async function joinByCode(raw, errEl) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return;
    const r = await cloud.joinAssignment(code);
    if (r.error) { if (errEl) setError(errEl, errText(r.error)); else { state.flash = errText(r.error); go('#/'); } return; }
    const a = await cloud.getAssignment(r.data);
    state.flash = S.joined(a.data ? a.data.title : code);
    if (location.hash === '#/') route(); else go('#/');
  }

  async function startAssignment(a, btn) {
    if (btn) btn.disabled = true;
    const r = await cloud.createEssay({ assignmentId: a.id, title: '', doc: editor.blankDoc() });
    if (r.error) {
      // Already started in another tab: find it.
      const mine = await cloud.myEssays(state.user.id);
      const e = mine.data && mine.data.find((x) => x.assignment_id === a.id);
      if (e) { go('#/essay/' + e.id); return; }
      if (btn) btn.disabled = false;
      announce(errText(r.error));
      return;
    }
    go('#/essay/' + r.data.id);
  }

  async function newPractice(btn) {
    if (btn) btn.disabled = true;
    const r = await cloud.createEssay({ assignmentId: null, title: '', doc: editor.blankDoc() });
    if (r.error) { if (btn) btn.disabled = false; announce(errText(r.error)); return; }
    go('#/essay/' + r.data.id);
  }

  async function deletePractice(id) {
    if (!window.confirm(S.confirmDeleteEssay)) return;
    const r = await cloud.deleteEssay(id);
    if (r.error) { announce(errText(r.error)); return; }
    route();
  }

  // ------------------------------------------------------------------ teacher
  async function teacherHome() {
    loading();
    const r = await cloud.myAssignments(state.user.id);
    if (r.error) { screen(S.teacherHome, [h('p', { class: 'form-error', text: errText(r.error) })]); return; }
    const list = h('ul', { class: 'rows' });
    r.data.forEach((a) => {
      const n = a.enrollments && a.enrollments[0] ? a.enrollments[0].count : 0;
      list.appendChild(h('li', { class: 'row' }, [
        h('div', { class: 'row-main' }, [
          h('h3', null, [h('a', { href: '#/assignment/' + a.id, text: a.title })]),
          h('p', { class: 'muted', text: [S.studentsCount(n), a.due_at && S.dueOn(dateOnly(a.due_at)), goalText(a)].filter(Boolean).join(' · ') })
        ]),
        h('span', { class: 'code-chip', 'aria-label': S.joinCodeIs + ' ' + a.join_code.split('').join(' '), text: a.join_code })
      ]));
    });
    if (!r.data.length) list.appendChild(h('li', { class: 'empty', text: S.noAssignmentsTeacher }));
    screen(S.teacherHome, [
      h('div', { class: 'section-head' }, [h('span'), h('a', { href: '#/assignments/new', class: 'btn primary', text: S.newAssignment })]),
      list
    ]);
  }

  function numInput(value, min, max) {
    return h('input', { type: 'number', inputmode: 'numeric', min: String(min), max: String(max), step: '1', value: value == null ? '' : String(value) });
  }

  async function assignmentForm(id) {
    let a = { title: '', instructions: '', min_words: 250, max_words: 400, min_paragraphs: 3, max_paragraphs: 5, allow_free_text: true, due_at: null };
    if (id) {
      loading();
      const r = await cloud.getAssignment(id);
      if (r.error || !r.data || r.data.teacher_id !== state.user.id) { notFound(); return; }
      a = r.data;
    }
    const err = formError();
    const title = h('input', { type: 'text', required: true, maxlength: '120', value: a.title });
    const instr = h('textarea', { rows: '4', maxlength: '2000' });
    instr.value = a.instructions || '';
    const minW = numInput(a.min_words, 0, 5000), maxW = numInput(a.max_words, 1, 5000);
    const minP = numInput(a.min_paragraphs, 1, 6), maxP = numInput(a.max_paragraphs, 1, 6);
    const free = h('input', { type: 'checkbox', checked: a.allow_free_text !== false });
    const due = h('input', { type: 'date', value: a.due_at ? new Date(a.due_at).toISOString().slice(0, 10) : '' });
    const pair = (legend, lo, hi) => h('fieldset', { class: 'field pair' }, [
      h('legend', { class: 'field-label', text: legend }),
      h('label', null, [h('span', { text: S.minLabel }), lo]),
      h('label', null, [h('span', { text: S.maxLabel }), hi])
    ]);
    const form = h('form', { class: 'form card' }, [
      err,
      field(S.assignmentTitle, title),
      field(S.assignmentInstructions, instr),
      pair(S.wordGoal, minW, maxW),
      pair(S.paragraphGoal, minP, maxP),
      h('p', { class: 'hint', text: S.defaultsNote }),
      h('label', { class: 'choice' }, [free, h('span', { text: S.allowFree })]),
      field(S.dueDate, due),
      h('button', { type: 'submit', class: 'btn primary big', text: id ? S.save : S.create })
    ]);
    const num = (el) => (el.value === '' ? null : Math.round(Number(el.value)));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setError(err, '');
      const fields = {
        title: title.value.trim(), instructions: instr.value.trim(),
        min_words: num(minW), max_words: num(maxW), min_paragraphs: num(minP), max_paragraphs: num(maxP),
        allow_free_text: free.checked,
        due_at: due.value ? new Date(due.value + 'T23:59:00').toISOString() : null
      };
      if (!fields.title) { setError(err, S.assignmentTitle); return; }
      await busy(form, async () => {
        const r = id ? await cloud.updateAssignment(id, fields) : await cloud.createAssignment(fields);
        if (r.error || !r.data) { setError(err, errText(r.error)); return; }
        go('#/assignment/' + r.data.id);
      });
    });
    const back = h('p', null, [h('a', { href: id ? '#/assignment/' + id : '#/', text: id ? S.backToAssignment : S.backToAssignments })]);
    screen(id ? S.editAssignment : S.newAssignment, [back, form], { narrow: true });
  }

  // rows: [{ name, essay: { id, status, word_count, paragraph_count, updated_at } | null }]
  function rosterTable(a, rows, essayHref) {
    const table = h('table', { class: 'roster' }, [
      h('thead', null, [h('tr', null, S.rosterCols.map((c) => h('th', { scope: 'col', text: c })))])
    ]);
    const tb = h('tbody');
    rows.forEach((row) => {
      const e = row.essay;
      const st = e ? e.status : 'none';
      const ok = meetsGoals(a, e);
      tb.appendChild(h('tr', null, [
        h('th', { scope: 'row', text: row.name }),
        h('td', null, [h('span', { class: 'badge status-' + st, text: S.statusName[st] })]),
        h('td', { text: e ? String(e.word_count) : '–' }),
        h('td', { text: e ? String(e.paragraph_count) : '–' }),
        h('td', { text: e ? formatTime(e.updated_at) : '–' }),
        h('td', null, e ? [
          h('span', { class: 'goal ' + (ok ? 'ok' : 'miss'), text: ok ? S.meetsGoals : S.missesGoals }), ' ',
          h('a', { href: essayHref(e), class: 'btn outline small', 'aria-label': S.viewEssayOf(row.name), text: S.view })
        ] : [])
      ]));
    });
    table.appendChild(tb);
    return table;
  }

  async function assignmentDetail(id) {
    loading();
    const [ar, rr] = await Promise.all([cloud.getAssignment(id), cloud.roster(id)]);
    if (ar.error || !ar.data || ar.data.teacher_id !== state.user.id) { notFound(); return; }
    const a = ar.data;
    const link = location.origin + location.pathname + '#/join/' + a.join_code;
    const share = h('section', { class: 'card share-card', 'aria-label': S.joinCodeIs }, [
      h('div', null, [h('p', { class: 'eyebrow', text: S.joinCodeIs }), h('p', { class: 'big-code', text: a.join_code })]),
      h('div', { class: 'share-link' }, [
        h('p', { class: 'eyebrow', text: S.shareLink }),
        h('input', { type: 'text', readonly: true, value: link, 'aria-label': S.shareLink, onfocus: (e) => e.target.select() }),
        h('button', {
          type: 'button', class: 'btn outline small', text: S.copyLink,
          onclick: () => navigator.clipboard && navigator.clipboard.writeText(link).then(() => announce(S.linkCopied))
        })
      ])
    ]);
    const people = rr.data && rr.data.length ? rosterTable(a, rr.data, (e) => '#/essay/' + e.id) : h('p', { class: 'empty', text: S.rosterEmpty });
    const del = h('button', {
      type: 'button', class: 'btn danger-outline small', text: S.deleteAssignment,
      onclick: async () => {
        if (!window.confirm(S.confirmDeleteAssignment)) return;
        const r = await cloud.deleteAssignment(a.id);
        if (r.error) { announce(errText(r.error)); return; }
        go('#/');
      }
    });
    screen(a.title, [
      h('p', null, [h('a', { href: '#/', text: S.backToAssignments })]),
      a.instructions ? h('p', { class: 'assignment-instructions', text: a.instructions }) : null,
      h('p', { class: 'muted', text: [goalText(a), a.due_at && S.dueOn(dateOnly(a.due_at))].filter(Boolean).join(' · ') }),
      share,
      h('h2', { text: S.roster + ' (' + (rr.data ? rr.data.length : 0) + ')' }),
      rr.error ? h('p', { class: 'form-error', text: errText(rr.error) }) : people,
      h('div', { class: 'section-head' }, [
        h('a', { href: '#/assignment/' + a.id + '/edit', class: 'btn outline small', text: S.editAssignment }), del
      ])
    ]);
  }

  // ------------------------------------------------------------------ sample class
  function demoData() {
    if (!state.demo) state.demo = SB.demoClass.load(editor.catalog);
    return state.demo;
  }

  // Counts come from the essay itself, the same way the editor computes them.
  function demoCounts(e) {
    const essay = editor.validate(e.doc);
    if (!essay) return;
    const m = SB.compose.model(essay, editor.catalog, S.titleBlank);
    e.word_count = SB.compose.wordCount(m);
    e.paragraph_count = SB.compose.paragraphCount(m);
  }

  function demoBanner() {
    return h('p', { class: 'demo-banner', role: 'note' }, [
      h('strong', { text: S.demoBannerTitle }), ' ' + S.demoBannerText + ' ',
      cloud.available ? h('a', { href: '#/signup', text: S.demoSignUp }) : null
    ]);
  }

  function demoClass() {
    const d = demoData();
    const a = d.assignment;
    d.students.forEach((s) => { if (s.essay) demoCounts(s.essay); });
    const returned = d.students.find((s) => s.featured && s.essay);
    screen(a.title, [
      demoBanner(),
      h('p', { class: 'muted', text: S.demoFrom(a.teacher) }),
      h('p', { class: 'assignment-instructions', text: a.instructions }),
      h('p', { class: 'muted', text: [goalText(a), S.dueOn(dateOnly(a.due_at))].join(' · ') }),
      h('section', { class: 'card share-card', 'aria-label': S.joinCodeIs }, [
        h('div', null, [h('p', { class: 'eyebrow', text: S.joinCodeIs }), h('p', { class: 'big-code', text: a.join_code })]),
        h('div', { class: 'share-link' }, [h('p', { class: 'muted', text: S.demoCodeNote })])
      ]),
      h('h2', { text: S.roster + ' (' + d.students.length + ')' }),
      rosterTable(a, d.students, (e) => '#/demo/' + e.id),
      returned ? h('div', { class: 'card demo-student' }, [
        h('h2', { text: S.demoStudentTitle }),
        h('p', { text: S.demoStudentText(returned.name) }),
        h('a', { href: '#/demo/' + returned.essay.id + '/student', class: 'btn primary', text: S.demoStudentOpen(returned.name) })
      ]) : null
    ]);
  }

  function demoEssay(id, asStudent) {
    const d = demoData();
    const s = d.students.find((x) => x.essay && x.essay.id === id);
    if (!s) { notFound(); return; }
    const row = s.essay;
    const a = d.assignment;
    row.demo = true;
    state.essay = row;
    const essay = editor.validate(row.doc) || editor.blankEssay();
    const assignment = Object.assign({}, a, { profiles: { display_name: a.teacher } });
    const meta = { status: row.status, submittedAt: row.submitted_at, teacherNote: row.teacher_note, teacherName: a.teacher, studentName: s.name };
    if (asStudent) {
      editorChrome({ back: { href: '#/demo', label: S.demoBack }, submit: row.status !== 'submitted' });
      show('editor');
      editor.open({ essay, assignment, meta, notice: S.demoStudentNotice(s.name), allowFree: a.allow_free_text, persist: demoPersist(row) });
    } else {
      editorChrome({ back: { href: '#/demo', label: S.demoBack }, returnable: row.status === 'submitted' });
      show('editor');
      editor.open({ essay, assignment, meta, notice: S.demoTeacherNotice, readOnly: true, persist: { kind: 'none' }, heading: S.statusViewing(s.name) });
    }
    document.title = (row.title || S.untitled) + ' · ' + S.appName;
  }

  // Edits to a sample essay stay in this page, so the roster reflects them.
  function demoPersist(row) {
    return { kind: 'demo', save: () => { row.doc = editor.stats().doc; row.updated_at = new Date().toISOString(); } };
  }

  // ------------------------------------------------------------------ router
  const PUBLIC = { '': true, try: true, signin: true, signup: true };

  async function route() {
    const hash = location.hash.replace(/^#\/?/, '');
    const parts = hash.split('/').filter(Boolean);
    const top = parts[0] || '';
    if (!(await leaveEditor())) {
      history.replaceState(null, '', '#/' + state.route);
      return;
    }
    state.route = hash;
    state.essay = null;
    if (top === 'demo') {
      if (!parts[1]) return demoClass();
      return demoEssay(parts[1], parts[2] === 'student');
    }
    if (!cloud.available) { openTry(); return; }

    if (top === 'join' && parts[1] && (!state.user || !state.profile)) {
      state.next = '#/join/' + parts[1];
      if (!state.user) { state.flash = S.joinSignUp; go('#/signup'); return; }
    }
    if (!PUBLIC[top] && !state.user) { state.next = '#/' + hash; go('#/signin'); return; }
    if (state.user && !state.profile && top !== 'try') { finishProfile(); return; }

    switch (top) {
      case '': return state.user ? (state.profile.role === 'teacher' ? teacherHome() : studentHome()) : welcome();
      case 'try': return openTry();
      case 'signin': return state.user ? go('#/') : authScreen('signin');
      case 'signup': return state.user ? go('#/') : authScreen('signup');
      case 'join': return joinByCode(parts[1], null);
      case 'essay': return parts[1] ? openEssay(parts[1]) : notFound();
      case 'assignments': return parts[1] === 'new' && state.profile.role === 'teacher' ? assignmentForm(null) : notFound();
      case 'assignment':
        if (!parts[1] || state.profile.role !== 'teacher') return notFound();
        return parts[2] === 'edit' ? assignmentForm(parts[1]) : assignmentDetail(parts[1]);
      default: return notFound();
    }
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    document.documentElement.classList.remove('no-js');
    editor.applyStrings();
    $('sign-out').addEventListener('click', signOut);
    $('submit').addEventListener('click', openSubmit);
    $('submit-confirm').addEventListener('click', confirmSubmit);
    $('submit-cancel').addEventListener('click', () => $('submit-dialog').close());
    $('return-essay').addEventListener('click', openReturn);
    $('return-confirm').addEventListener('click', confirmReturn);
    $('return-cancel').addEventListener('click', () => $('return-dialog').close());
    ['submit-dialog', 'return-dialog'].forEach((id) => {
      const dlg = $(id);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    });
    window.addEventListener('hashchange', route);
    if (!cloud.available && !/^#\/?demo/.test(location.hash)) { openTry(); return; }
    await loadSession();
    route();
  }

  boot();
})();
