-- Stem Blocks: teachers, students, assignments and saved essays.
--
-- Who can see what (enforced by row level security below):
--   * A student sees and edits only their own essays, and the assignments they joined.
--   * A teacher sees their own assignments, who joined them, and the essays written for them.
--   * Nobody signed out can read anything.
-- Joining an assignment by code and returning an essay for revision go through
-- two functions, so a student never needs to read the assignments table to join.

create schema if not exists private;
grant usage on schema private to authenticated;

-- Six-character join code from letters and digits that are hard to confuse (no 0/O, 1/I/L).
create function private.new_join_code() returns text
  language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := uuid_send(gen_random_uuid());
  code text := '';
begin
  for i in 0..5 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return code;
end
$$;
grant execute on function private.new_join_code() to authenticated;

create function private.touch_updated_at() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id           text primary key default auth.uid() references auth."user"(id) on delete cascade,
  role         text not null check (role in ('teacher', 'student')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- ---------------------------------------------------------------- assignments
create table public.assignments (
  id              uuid primary key default gen_random_uuid(),
  teacher_id      text not null default auth.uid() references public.profiles(id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 120),
  instructions    text not null default '' check (char_length(instructions) <= 2000),
  join_code       text not null unique default private.new_join_code(),
  min_words       int check (min_words between 0 and 5000),
  max_words       int check (max_words between 1 and 5000),
  min_paragraphs  int check (min_paragraphs between 1 and 6),
  max_paragraphs  int check (max_paragraphs between 1 and 6),
  allow_free_text boolean not null default true,
  due_at          timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (min_words is null or max_words is null or min_words <= max_words),
  check (min_paragraphs is null or max_paragraphs is null or min_paragraphs <= max_paragraphs)
);
create index assignments_teacher_idx on public.assignments (teacher_id);
create trigger assignments_touch before update on public.assignments
  for each row execute function private.touch_updated_at();
alter table public.assignments enable row level security;

-- ---------------------------------------------------------------- enrollments
create table public.enrollments (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id    text not null default auth.uid() references public.profiles(id) on delete cascade,
  joined_at     timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index enrollments_student_idx on public.enrollments (student_id);
alter table public.enrollments enable row level security;

-- ---------------------------------------------------------------- essays
create table public.essays (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references public.profiles(id) on delete cascade,
  assignment_id   uuid references public.assignments(id) on delete set null,
  title           text not null default '' check (char_length(title) <= 120),
  doc             jsonb not null check (octet_length(doc::text) <= 300000),
  word_count      int not null default 0 check (word_count >= 0),
  paragraph_count int not null default 0 check (paragraph_count >= 0),
  status          text not null default 'draft' check (status in ('draft', 'submitted', 'returned')),
  teacher_note    text check (char_length(teacher_note) <= 2000),
  submitted_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index essays_owner_idx on public.essays (owner_id);
create index essays_assignment_idx on public.essays (assignment_id);
-- One essay per student per assignment.
create unique index essays_one_per_assignment on public.essays (owner_id, assignment_id) where assignment_id is not null;
create trigger essays_touch before update on public.essays
  for each row execute function private.touch_updated_at();
alter table public.essays enable row level security;

-- ---------------------------------------------------------------- membership helpers
-- SECURITY DEFINER so policies can read across tables without recursive policy checks.
-- They live in "private", which the Data API does not serve, and only ever answer
-- about the signed-in user.
create function private.is_teacher() returns boolean
  language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'teacher') $$;

create function private.my_assignment_ids() returns setof uuid
  language sql stable security definer set search_path = ''
as $$ select id from public.assignments where teacher_id = (select auth.uid()) $$;

create function private.my_enrolled_ids() returns setof uuid
  language sql stable security definer set search_path = ''
as $$ select assignment_id from public.enrollments where student_id = (select auth.uid()) $$;

create function private.my_student_ids() returns setof text
  language sql stable security definer set search_path = ''
as $$
  select e.student_id from public.enrollments e
  join public.assignments a on a.id = e.assignment_id
  where a.teacher_id = (select auth.uid())
$$;

create function private.my_teacher_ids() returns setof text
  language sql stable security definer set search_path = ''
as $$
  select a.teacher_id from public.assignments a
  join public.enrollments e on e.assignment_id = a.id
  where e.student_id = (select auth.uid())
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.new_join_code(), private.is_teacher(), private.my_assignment_ids(),
  private.my_enrolled_ids(), private.my_student_ids(), private.my_teacher_ids() to authenticated;

-- ---------------------------------------------------------------- policies: profiles
-- Read: yourself, the students in your assignments, and the teachers of assignments you joined.
create policy "profiles_select" on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or id in (select private.my_student_ids())
  or id in (select private.my_teacher_ids())
);
create policy "profiles_insert_self" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles_update_self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select, insert on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;   -- the role can't be changed later

-- ---------------------------------------------------------------- policies: assignments
create policy "assignments_select" on public.assignments for select to authenticated using (
  teacher_id = (select auth.uid())
  or id in (select private.my_enrolled_ids())
);
create policy "assignments_insert_teacher" on public.assignments for insert to authenticated
  with check (teacher_id = (select auth.uid()) and (select private.is_teacher()));
create policy "assignments_update_own" on public.assignments for update to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy "assignments_delete_own" on public.assignments for delete to authenticated
  using (teacher_id = (select auth.uid()));
grant select, delete on public.assignments to authenticated;
grant insert (title, instructions, min_words, max_words, min_paragraphs, max_paragraphs, allow_free_text, due_at)
  on public.assignments to authenticated;
grant update (title, instructions, min_words, max_words, min_paragraphs, max_paragraphs, allow_free_text, due_at)
  on public.assignments to authenticated;

-- ---------------------------------------------------------------- policies: enrollments
-- Joining happens only through public.join_assignment(code); leaving is a delete.
create policy "enrollments_select" on public.enrollments for select to authenticated using (
  student_id = (select auth.uid())
  or assignment_id in (select private.my_assignment_ids())
);
create policy "enrollments_delete" on public.enrollments for delete to authenticated using (
  student_id = (select auth.uid())
  or assignment_id in (select private.my_assignment_ids())
);
grant select, delete on public.enrollments to authenticated;

-- ---------------------------------------------------------------- policies: essays
create policy "essays_select" on public.essays for select to authenticated using (
  owner_id = (select auth.uid())
  or assignment_id in (select private.my_assignment_ids())
);
create policy "essays_insert_own" on public.essays for insert to authenticated with check (
  owner_id = (select auth.uid())
  and (assignment_id is null or assignment_id in (select private.my_enrolled_ids()))
);
-- A student edits a draft or a returned essay; submitting locks it until the teacher returns it.
create policy "essays_update_own" on public.essays for update to authenticated
  using (owner_id = (select auth.uid()) and status in ('draft', 'returned'))
  with check (owner_id = (select auth.uid()) and status in ('draft', 'returned', 'submitted'));
create policy "essays_delete_own" on public.essays for delete to authenticated
  using (owner_id = (select auth.uid()) and status <> 'submitted');
grant select, delete on public.essays to authenticated;
grant insert (assignment_id, title, doc, word_count, paragraph_count) on public.essays to authenticated;
grant update (title, doc, word_count, paragraph_count, status, submitted_at) on public.essays to authenticated;

-- ---------------------------------------------------------------- functions the app calls
-- Join an assignment by its code. Returns the assignment id, or raises 'no_such_code'.
create function public.join_assignment(code text) returns uuid
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  a_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  select id into a_id from public.assignments where join_code = upper(btrim(code));
  if a_id is null then
    raise exception 'no_such_code' using errcode = 'P0002';
  end if;
  insert into public.enrollments (assignment_id, student_id)
    values (a_id, (select auth.uid()))
    on conflict do nothing;
  return a_id;
end
$$;
revoke execute on function public.join_assignment(text) from public, anon;
grant execute on function public.join_assignment(text) to authenticated;

-- A teacher sends a submitted essay back for revision, with an optional note.
create function public.return_essay(essay_id uuid, note text) returns void
  language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.essays e
     set status = 'returned', teacher_note = nullif(left(btrim(coalesce(note, '')), 2000), '')
   where e.id = essay_id
     and e.status = 'submitted'
     and e.assignment_id in (select a.id from public.assignments a where a.teacher_id = (select auth.uid()));
  if not found then
    raise exception 'not_returnable' using errcode = 'P0002';
  end if;
end
$$;
revoke execute on function public.return_essay(uuid, text) from public, anon;
grant execute on function public.return_essay(uuid, text) to authenticated;
