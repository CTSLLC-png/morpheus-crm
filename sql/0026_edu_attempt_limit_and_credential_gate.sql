-- Academy — three tries per checkpoint, and no credential without passing.
--
-- 1. A learner gets 3 tries at each checkpoint. After the third failure it
--    locks until staff give 3 more (edu_grant_checkpoint_tries). Once passed, a
--    checkpoint is closed: the answers have been shown, so a retake means nothing.
-- 2. A credential can be issued only to a participant who has passed every
--    open checkpoint in the course. A trigger enforces it for every caller.
--
-- Requires sql/0024 and sql/0025. Works with the client already deployed, which
-- shows these refusals as an error message, so apply this before merging.

create table if not exists public.edu_checkpoint_grant (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants(id) on delete cascade,
  module_id      uuid not null references public.edu_modules(id) on delete cascade,
  granted_by     uuid default auth.uid(),
  granted_at     timestamptz not null default clock_timestamp()
);
comment on table public.edu_checkpoint_grant is
  'Each row restarts a learner''s 3 tries at one checkpoint. Written only by edu_grant_checkpoint_tries.';
create index if not exists edu_checkpoint_grant_idx on public.edu_checkpoint_grant (participant_id, module_id, granted_at desc);
alter table public.edu_checkpoint_grant enable row level security;
revoke all on public.edu_checkpoint_grant from anon, authenticated;
grant select on public.edu_checkpoint_grant to authenticated;
drop policy if exists "Staff read checkpoint grants" on public.edu_checkpoint_grant;
create policy "Staff read checkpoint grants" on public.edu_checkpoint_grant
  for select to authenticated using (public.current_user_role() in ('super_admin', 'trainer'));

-- Internal: where one participant stands on one checkpoint.
create or replace function public.edu_checkpoint_standing(p_participant_id uuid, p_module_id uuid)
returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'passed', coalesce(bool_or(a.passed), false),
    'tries_allowed', 3,
    'tries_left', greatest(0, 3 - count(*) filter (where a.attempted_at > coalesce(
      (select max(g.granted_at) from public.edu_checkpoint_grant g
        where g.participant_id = p_participant_id and g.module_id = p_module_id), '-infinity'))))
  from public.edu_checkpoint_attempts a
  where a.participant_id = p_participant_id and a.module_id = p_module_id;
$$;
revoke all on function public.edu_checkpoint_standing(uuid, uuid) from public, anon, authenticated;

create or replace function public.edu_my_checkpoint_standing(p_module_id uuid)
returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public.edu_checkpoint_standing(public.current_participant_id(), p_module_id);
$$;
revoke all on function public.edu_my_checkpoint_standing(uuid) from public, anon;
grant execute on function public.edu_my_checkpoint_standing(uuid) to authenticated;

create or replace function public.edu_grant_checkpoint_tries(p_participant_id uuid, p_module_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if coalesce(public.current_user_role(), '') not in ('super_admin', 'trainer') then
    raise exception 'Only staff can give more tries.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_participant_id::text || p_module_id::text, 0));
  v := public.edu_checkpoint_standing(p_participant_id, p_module_id);
  if (v->>'passed')::boolean or (v->>'tries_left')::int > 0 then
    raise exception 'This checkpoint is not locked.' using errcode = '22023';
  end if;
  insert into public.edu_checkpoint_grant (participant_id, module_id) values (p_participant_id, p_module_id);
end $$;
revoke all on function public.edu_grant_checkpoint_tries(uuid, uuid) from public, anon;
grant execute on function public.edu_grant_checkpoint_tries(uuid, uuid) to authenticated;

-- As in sql/0024, plus the limit.
create or replace function public.edu_submit_checkpoint(p_module_id uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_participant uuid := public.current_participant_id();
  v_total   integer;
  v_valid   integer;
  v_correct integer;
  v_score   integer;
  v_passed  boolean;
  v_answers jsonb;
  v_results jsonb;
  v_standing jsonb;
begin
  if v_participant is null then
    raise exception 'Only an enrolled participant can submit a checkpoint.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.edu_modules m join public.edu_courses c on c.id = m.course_id
    where m.id = p_module_id and c.is_published and m.status = 'available'
  ) then
    raise exception 'This checkpoint is not open.' using errcode = '42501';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Answers are missing.' using errcode = '22023';
  end if;

  -- One submission at a time, so parallel requests cannot buy extra tries.
  perform pg_advisory_xact_lock(hashtextextended(v_participant::text || p_module_id::text, 0));
  v_standing := public.edu_checkpoint_standing(v_participant, p_module_id);
  if (v_standing->>'passed')::boolean then
    raise exception 'You have already passed this checkpoint.' using errcode = '22023';
  end if;
  if (v_standing->>'tries_left')::int = 0 then
    raise exception 'You have used all 3 tries. Ask your trainer for more.' using errcode = '22023';
  end if;

  -- Only this module's questions are kept, so stray keys are never stored.
  select count(*),
         count(*) filter (where a.ans in (select to_jsonb(i) from generate_series(0, jsonb_array_length(q.options) - 1) i)),
         count(*) filter (where a.ans = to_jsonb(q.correct_index)),
         jsonb_object_agg(q.id, a.ans)
    into v_total, v_valid, v_correct, v_answers
  from public.edu_checkpoint_questions q
  cross join lateral (select p_answers -> q.id::text as ans) a
  where q.module_id = p_module_id;

  if v_total = 0 then
    raise exception 'This checkpoint has no questions yet.' using errcode = '22023';
  end if;
  if v_valid <> v_total then
    raise exception 'Answer every question before submitting.' using errcode = '22023';
  end if;

  -- Pass on the exact share, not the rounded score.
  v_score  := round(v_correct * 100.0 / v_total);
  v_passed := v_correct * 100 >= v_total * 80;

  insert into public.edu_checkpoint_attempts (participant_id, module_id, score, passed, answers, attempted_at)
  values (v_participant, p_module_id, v_score, v_passed, v_answers, clock_timestamp());

  if v_passed then
    insert into public.edu_progress (participant_id, lesson_id)
    select v_participant, l.id from public.edu_lessons l
    where l.module_id = p_module_id and l.kind = 'checkpoint'
    on conflict (participant_id, lesson_id) do nothing;
  end if;

  select jsonb_object_agg(q.id,
           jsonb_build_object('is_correct', v_answers -> q.id::text = to_jsonb(q.correct_index))
           || case when v_passed
                then jsonb_build_object('correct_index', q.correct_index, 'explanation', q.explanation)
                else '{}'::jsonb end)
    into v_results
  from public.edu_checkpoint_questions q
  where q.module_id = p_module_id;

  return jsonb_build_object('score', v_score, 'correct', v_correct, 'total', v_total,
                            'passed', v_passed, 'results', v_results,
                            'tries_allowed', 3, 'tries_left', (v_standing->>'tries_left')::int - 1);
end $$;

-- ── Credentials ───────────────────────────────────────────────
create or replace function public.edu_credential_requires_passes()
returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_needed integer; v_missing text;
begin
  if tg_op = 'UPDATE' then
    -- Leave revoking, expiry and a deleted course (course_id set null) alone.
    if new.status <> 'active' or new.course_id is null
       or (old.status = 'active' and new.course_id is not distinct from old.course_id
           and new.participant_id is not distinct from old.participant_id) then
      return new;
    end if;
  end if;
  if new.participant_id is null or new.course_id is null then
    raise exception 'A credential needs a participant and a course.' using errcode = '23514';
  end if;

  select count(*),
         string_agg('Module ' || m.sort_order, ', ' order by m.sort_order) filter (where not exists (
           select 1 from public.edu_checkpoint_attempts a
           where a.module_id = m.id and a.participant_id = new.participant_id and a.passed))
    into v_needed, v_missing
  from public.edu_modules m
  where m.course_id = new.course_id and m.status = 'available'
    and exists (select 1 from public.edu_checkpoint_questions q where q.module_id = m.id);

  if v_needed = 0 then
    raise exception 'This course has no checkpoints to pass yet.' using errcode = '23514';
  end if;
  if v_missing is not null then
    raise exception 'Credential not issued. Checkpoints not passed: %.', v_missing using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.edu_credential_requires_passes() from public, anon, authenticated;
drop trigger if exists trg_credential_requires_passes on public.edu_credentials;
create trigger trg_credential_requires_passes before insert or update on public.edu_credentials
  for each row execute function public.edu_credential_requires_passes();
