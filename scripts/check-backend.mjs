#!/usr/bin/env node
/*
  Checks the backend's access rules as real users, through the Data API:
  a teacher, two students, and a signed-out visitor.
  Creates three test users (printed as "test user:"); delete them afterwards with
    aws amplifygen3 local backend user delete --email <email> --yes
  Run against the local stack or a preview deployment, never production:
    AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... CHECK_PASSWORD=... node scripts/check-backend.mjs
*/
import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js';

const password = process.env.CHECK_PASSWORD;
if (!password) throw new Error('Set CHECK_PASSWORD to a throwaway test password');
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) failures++; };
const stamp = Date.now();

async function user(tag, role) {
  const c = createClientFromEnv();
  const email = `check-${tag}-${stamp}@example.com`;
  console.log('test user:', email);
  for (const r of [await c.auth.signUp.email({ email, password, name: tag }), await c.auth.signIn.email({ email, password })]) {
    if (r.error) throw new Error(tag + ': ' + r.error.message);
  }
  const p = await c.from('profiles').insert({ role, display_name: 'Check ' + tag }).select().single();
  if (p.error) throw new Error(tag + ' profile: ' + p.error.message);
  c.id = p.data.id;
  return c;
}

const doc = { version: 1, savedAt: null, title: '', paragraphs: [{ id: 'p1', kind: 'intro', blocks: [] }] };
const T = await user('teacher', 'teacher');
const A = await user('student-a', 'student');
const B = await user('student-b', 'student');
const anon = createClientFromEnv();
const cleanup = [];

try {
  // Assignments
  const a = await T.from('assignments').insert({ title: 'Check assignment', min_words: 10 }).select().single();
  ok(!a.error && /^[A-Z2-9]{6}$/.test(a.data.join_code), 'teacher creates an assignment with a join code');
  cleanup.push(() => T.from('assignments').delete().eq('id', a.data.id));
  const sa = await A.from('assignments').insert({ title: 'Nope' }).select();
  ok(!!sa.error, 'a student cannot create an assignment');
  ok(((await A.from('assignments').select('id')).data || []).length === 0, 'a student sees no assignments before joining');

  // Joining
  const bad = await A.rpc('join_assignment', { code: 'ZZZZZZ' });
  ok(!!bad.error && /no_such_code/.test(bad.error.message), 'a wrong code is refused');
  const j = await A.rpc('join_assignment', { code: a.data.join_code.toLowerCase() });
  ok(!j.error && j.data === a.data.id, 'student A joins with the code (any case)');
  ok(((await A.from('assignments').select('id')).data || []).length === 1, 'student A now sees the assignment');
  ok(((await B.from('assignments').select('id')).data || []).length === 0, 'student B still sees nothing');
  const ae = await anon.rpc('join_assignment', { code: a.data.join_code });
  ok(!!ae.error, 'a signed-out visitor cannot join');

  // Essays
  const e = await A.from('essays').insert({ assignment_id: a.data.id, title: 'A essay', doc, word_count: 3, paragraph_count: 1 }).select().single();
  ok(!e.error, 'student A starts an essay for the assignment');
  const be = await B.from('essays').insert({ assignment_id: a.data.id, title: 'B', doc }).select();
  ok(!!be.error, 'student B cannot write an essay for an assignment they did not join');
  const bp = await B.from('essays').insert({ title: 'B practice', doc }).select().single();
  ok(!bp.error, 'student B can write a practice essay');
  cleanup.push(() => B.from('essays').delete().eq('id', bp.data.id));
  ok(((await B.from('essays').select('id').eq('id', e.data.id)).data || []).length === 0, "student B cannot read A's essay");
  ok(((await T.from('essays').select('id').eq('id', e.data.id)).data || []).length === 1, "the teacher reads A's essay");
  ok(((await T.from('essays').select('id').eq('id', bp.data.id)).data || []).length === 0, "the teacher cannot read B's practice essay");
  ok(((await anon.from('essays').select('id')).data || []).length === 0, 'a signed-out visitor reads no essays');
  const tEdit = await T.from('essays').update({ title: 'hacked' }).eq('id', e.data.id).select();
  ok((tEdit.data || []).length === 0, "the teacher cannot edit a student's words");
  const steal = await A.from('essays').update({ teacher_note: 'x' }).eq('id', e.data.id).select();
  ok(!!steal.error, 'a student cannot write the teacher note');

  // Profiles
  const tp = await T.from('profiles').select('display_name').eq('id', A.id);
  ok((tp.data || []).length === 1, "the teacher sees student A's name");
  ok(((await T.from('profiles').select('id').eq('id', B.id)).data || []).length === 0, "the teacher cannot see student B's profile");
  ok(((await A.from('profiles').select('id').eq('id', T.id)).data || []).length === 1, "student A sees the teacher's name");
  const role = await A.from('profiles').update({ role: 'teacher' }).eq('id', A.id).select();
  ok(!!role.error, 'a student cannot change their role to teacher');

  // Submit, lock, return
  const sub = await A.from('essays').update({ status: 'submitted', submitted_at: new Date().toISOString() }).eq('id', e.data.id).select().single();
  ok(!sub.error && sub.data.status === 'submitted', 'student A submits');
  const locked = await A.from('essays').update({ title: 'changed' }).eq('id', e.data.id).select();
  ok((locked.data || []).length === 0, 'a submitted essay is locked');
  const noRet = await B.rpc('return_essay', { essay_id: e.data.id, note: 'x' });
  ok(!!noRet.error, 'another student cannot send it back');
  const ret = await T.rpc('return_essay', { essay_id: e.data.id, note: 'Add a source.' });
  ok(!ret.error, 'the teacher sends it back with a note');
  const after = await A.from('essays').select('status, teacher_note').eq('id', e.data.id).single();
  ok(after.data.status === 'returned' && after.data.teacher_note === 'Add a source.', 'student A sees "returned" and the note');
  const edit = await A.from('essays').update({ title: 'Revised' }).eq('id', e.data.id).select();
  ok((edit.data || []).length === 1, 'student A can edit again');
  const del = await A.from('essays').delete().eq('id', e.data.id).select();
  ok((del.data || []).length === 1, 'student A can delete their own unsubmitted essay');
} finally {
  for (const f of cleanup.reverse()) await f();
}
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll backend checks passed');
process.exitCode = failures ? 1 : 0;
