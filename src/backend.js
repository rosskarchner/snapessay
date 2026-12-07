/*
  Backend: the ONLY module that talks to a server, and the only server it talks
  to is this app's own Amplify Gen 3 backend (sign-in + Postgres with row level
  security). Bundled by build.js with esbuild; the URL and publishable key are
  inlined at build time. Without them the app runs in "Try it" mode only.

  Every function resolves to { data, error } and never throws. error.code is
  one of the codes in friendlyError() below, or the backend's own code.
*/
import { createClient } from '@aws-amplifygen3/backend-client-js';

/* global __BACKEND_URL__, __BACKEND_KEY__ */
const URL_ = typeof __BACKEND_URL__ === 'string' ? __BACKEND_URL__ : '';
const KEY = typeof __BACKEND_KEY__ === 'string' ? __BACKEND_KEY__ : '';

let client = null;
function c() {
  if (!client) client = createClient(URL_, KEY);
  return client;
}

const ESSAY_LIST = 'id, title, status, word_count, paragraph_count, assignment_id, updated_at, submitted_at, teacher_note';

function fail(code, message) { return { data: null, error: { code, message: message || code } }; }

async function run(fn) {
  if (!URL_) return fail('offline', 'No backend configured');
  try {
    const r = await fn();
    if (r && r.error) {
      const e = r.error;
      return { data: null, error: { code: e.code || (e.status === 0 ? 'network' : 'error'), message: e.message || String(e), status: e.status } };
    }
    return { data: r ? r.data : null, error: null };
  } catch (e) {
    return fail('network', e && e.message);
  }
}

async function currentUser() {
  const r = await run(() => c().auth.getSession());
  if (r.error) return r;
  const s = r.data && r.data.session;
  return { data: s ? s.user : null, error: null };
}

const api = {
  available: !!URL_,

  // ---- sign-in
  currentUser,
  signUp: ({ email, password, name }) => run(() => c().auth.signUp.email({ email, password, name })),
  signIn: ({ email, password }) => run(() => c().auth.signIn.email({ email, password })),
  signOut: () => run(() => c().auth.signOut()),
  requestPasswordReset: (email, redirectTo) => run(() => c().auth.requestPasswordReset({ email, redirectTo })),
  resetPassword: (token, newPassword) => run(() => c().auth.resetPassword({ token, newPassword })),

  // ---- profile (role is chosen once, at sign-up)
  async myProfile() {
    const u = await currentUser();
    if (u.error || !u.data) return u;
    const r = await run(() => c().from('profiles').select('id, role, display_name').eq('id', u.data.id).maybeSingle());
    if (r.error) return r;
    return { data: r.data ? Object.assign({ email: u.data.email || '' }, r.data) : null, error: null };
  },
  createProfile: (role, displayName) =>
    run(() => c().from('profiles').insert({ role, display_name: displayName }).select('id, role, display_name').single()),
  renameProfile: (id, displayName) =>
    run(() => c().from('profiles').update({ display_name: displayName }).eq('id', id).select('id, role, display_name').single()),

  // ---- essays (students; teachers read their assignments' essays)
  myEssays: (ownerId) => run(() => c().from('essays').select(ESSAY_LIST).eq('owner_id', ownerId).order('updated_at', { ascending: false })),
  getEssay: (id) => run(() => c().from('essays')
    .select('*, assignments!essays_assignment_id_fkey(*, profiles!assignments_teacher_id_fkey(display_name)), profiles!essays_owner_id_fkey(display_name)')
    .eq('id', id).maybeSingle()),
  createEssay: ({ assignmentId, title, doc }) => run(() => c().from('essays')
    .insert({ assignment_id: assignmentId || null, title: title || '', doc, word_count: 0, paragraph_count: 0 })
    .select('id').single()),
  saveEssay: (id, { title, doc, wordCount, paragraphCount }) => run(() => c().from('essays')
    .update({ title, doc, word_count: wordCount, paragraph_count: paragraphCount })
    .eq('id', id).select('id, updated_at, status').maybeSingle()),
  submitEssay: (id, { title, doc, wordCount, paragraphCount }) => run(() => c().from('essays')
    .update({ title, doc, word_count: wordCount, paragraph_count: paragraphCount, status: 'submitted', submitted_at: new Date().toISOString() })
    .eq('id', id).select('id, updated_at, status, submitted_at').maybeSingle()),
  deleteEssay: (id) => run(() => c().from('essays').delete().eq('id', id).select('id')),
  returnEssay: (id, note) => run(() => c().rpc('return_essay', { essay_id: id, note: note || '' })),

  // ---- assignments
  joinAssignment: (code) => run(() => c().rpc('join_assignment', { code })),
  leaveAssignment: (assignmentId, studentId) =>
    run(() => c().from('enrollments').delete().eq('assignment_id', assignmentId).eq('student_id', studentId).select('assignment_id')),
  myEnrollments: (studentId) => run(() => c().from('enrollments')
    .select('assignment_id, joined_at, assignments!enrollments_assignment_id_fkey(*, profiles!assignments_teacher_id_fkey(display_name))')
    .eq('student_id', studentId).order('joined_at', { ascending: false })),
  myAssignments: (teacherId) => run(() => c().from('assignments')
    .select('*, enrollments(count)')
    .eq('teacher_id', teacherId).order('created_at', { ascending: false })),
  getAssignment: (id) => run(() => c().from('assignments').select('*, profiles!assignments_teacher_id_fkey(display_name)').eq('id', id).maybeSingle()),
  createAssignment: (fields) => run(() => c().from('assignments').insert(fields).select('*').single()),
  updateAssignment: (id, fields) => run(() => c().from('assignments').update(fields).eq('id', id).select('*').maybeSingle()),
  deleteAssignment: (id) => run(() => c().from('assignments').delete().eq('id', id).select('id')),
  roster: async (assignmentId) => {
    const [people, essays] = await Promise.all([
      run(() => c().from('enrollments').select('student_id, joined_at, profiles!enrollments_student_id_fkey(display_name)').eq('assignment_id', assignmentId)),
      run(() => c().from('essays').select(ESSAY_LIST + ', owner_id').eq('assignment_id', assignmentId))
    ]);
    if (people.error) return people;
    if (essays.error) return essays;
    const byOwner = new Map(essays.data.map((e) => [e.owner_id, e]));
    const rows = people.data.map((p) => ({
      studentId: p.student_id,
      name: (p.profiles && p.profiles.display_name) || '',
      joinedAt: p.joined_at,
      essay: byOwner.get(p.student_id) || null
    }));
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return { data: rows, error: null };
  }
};

window.SB = window.SB || {};
window.SB.cloud = api;
