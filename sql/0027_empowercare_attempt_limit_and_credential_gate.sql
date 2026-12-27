-- EmpowerCare — the Academy rules of sql/0026, on EmpowerCare's own tables.
--
-- 1. Three tries per assessment: remediation_limit goes from 1 retake to 2, and
--    is now enforced (it was only displayed). After the last failure the
--    assessment locks until staff give 3 more. A passed assessment is closed.
--    VOID attempts do not use up a try.
-- 2. A credential needs a pass on every assessment. A pass means submitted,
--    marked pass, no auto-fail, and at or above the threshold when a score is
--    recorded, so an attempt marked pass by mistake does not count.
--
-- Existing gates, attempt immutability and admission rules are unchanged.

update empowercare.assessment set remediation_limit = 2 where remediation_limit = 1;

create table if not exists empowercare.attempt_grant (
  id             uuid primary key default gen_random_uuid(),
  enrollment_id  uuid not null references empowercare.enrollment(id) on delete cascade,
  assessment_key text not null references empowercare.assessment(key),
  granted_by     uuid default auth.uid(),
  granted_at     timestamptz not null default now()
);
comment on table empowercare.attempt_grant is
  'Each row gives one learner another full set of tries at one assessment. Written only by public.ec_grant_attempts.';
create index if not exists attempt_grant_idx on empowercare.attempt_grant (enrollment_id, assessment_key);
alter table empowercare.attempt_grant enable row level security;
revoke all on empowercare.attempt_grant from anon, authenticated;
grant select on empowercare.attempt_grant to authenticated;
drop policy if exists staff_read on empowercare.attempt_grant;
create policy staff_read on empowercare.attempt_grant for select to authenticated using (empowercare.is_staff());

-- Internal: where one enrollment stands on one assessment.
create or replace function empowercare.attempt_standing(p_enrollment uuid, p_key text, p_except uuid default null)
returns table (passed boolean, tries_used integer, tries_allowed integer)
language sql stable security definer set search_path = empowercare, pg_temp as $$
  select
    exists (select 1 from empowercare.attempt t
             where t.enrollment_id = p_enrollment and t.assessment_key = a.key
               and t.id is distinct from p_except
               and t.status = 'SUBMITTED' and t.pass and not coalesce(t.autofail, false)
               and (t.pct is null or t.pct >= a.threshold)),
    (select count(*)::int from empowercare.attempt t
      where t.enrollment_id = p_enrollment and t.assessment_key = a.key
        and t.id is distinct from p_except and t.status <> 'VOID'),
    (a.remediation_limit + 1) * (1 + (select count(*)::int from empowercare.attempt_grant g
      where g.enrollment_id = p_enrollment and g.assessment_key = a.key))
  from empowercare.assessment a where a.key = p_key;
$$;
revoke all on function empowercare.attempt_standing(uuid, text, uuid) from public, anon, authenticated;

create or replace function empowercare.enforce_attempt_limit()
returns trigger
language plpgsql security definer set search_path = empowercare, pg_temp as $$
declare s record;
begin
  if new.status = 'VOID' then return new; end if;
  -- Finishing an attempt already counted is not a new try.
  if tg_op = 'UPDATE' and old.status <> 'VOID'
     and new.enrollment_id = old.enrollment_id and new.assessment_key = old.assessment_key then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.enrollment_id::text || new.assessment_key, 0));
  select * into s from empowercare.attempt_standing(new.enrollment_id, new.assessment_key, new.id);
  if s.passed then
    raise exception 'LIMIT: This assessment is already passed.' using errcode = '23514';
  end if;
  if s.tries_used >= s.tries_allowed then
    raise exception 'LIMIT: All % tries are used. A trainer must give more.', s.tries_allowed using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function empowercare.enforce_attempt_limit() from public, anon, authenticated;
-- Named to run after trg_enforce_gate, so the existing gate messages come first.
drop trigger if exists trg_enforce_limit on empowercare.attempt;
create trigger trg_enforce_limit before insert or update of enrollment_id, assessment_key, status on empowercare.attempt
  for each row execute function empowercare.enforce_attempt_limit();

create or replace function empowercare.credential_requires_passes()
returns trigger
language plpgsql security definer set search_path = empowercare, pg_temp as $$
declare v_participant uuid; v_state empowercare.ec_state; v_total integer; v_missing text;
begin
  -- Revoking, expiring and refreshing an unchanged credential stay possible.
  if tg_op = 'UPDATE' and (new.status <> 'ACTIVE' or (old.status = 'ACTIVE'
       and new.enrollment_id = old.enrollment_id and new.participant_id = old.participant_id)) then
    return new;
  end if;
  select participant_id, state into v_participant, v_state from empowercare.enrollment where id = new.enrollment_id;
  if v_participant is distinct from new.participant_id then
    raise exception 'Credential not issued. The participant does not match the enrollment.' using errcode = '23514';
  end if;
  if v_state = 'COHORT_EXIT' then
    raise exception 'Credential not issued. The participant has exited the cohort.' using errcode = '23514';
  end if;
  select count(*), string_agg(a.name, ', ' order by a.sort_order) filter (where not s.passed)
    into v_total, v_missing
  from empowercare.assessment a
  cross join lateral empowercare.attempt_standing(new.enrollment_id, a.key) s;
  if v_total = 0 then
    raise exception 'Credential not issued. No assessments are configured.' using errcode = '23514';
  end if;
  if v_missing is not null then
    raise exception 'Credential not issued. Not passed: %.', v_missing using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function empowercare.credential_requires_passes() from public, anon, authenticated;
drop trigger if exists trg_credential_requires_passes on empowercare.credential;
create trigger trg_credential_requires_passes before insert or update on empowercare.credential
  for each row execute function empowercare.credential_requires_passes();

-- ── Called by the EmpowerCare screen ──────────────────────────
create or replace function public.ec_attempt_standings()
returns table (enrollment_id uuid, assessment_key text, passed boolean, tries_used integer, tries_allowed integer, locked boolean)
language sql stable security definer set search_path = empowercare, pg_temp as $$
  select e.id, a.key, s.passed, s.tries_used, s.tries_allowed,
         -- Out of tries, with no attempt still being scored.
         not s.passed and s.tries_used >= s.tries_allowed and not exists (
           select 1 from empowercare.attempt t where t.enrollment_id = e.id
              and t.assessment_key = a.key and t.status = 'OPEN')
  from empowercare.enrollment e
  cross join empowercare.assessment a
  cross join lateral empowercare.attempt_standing(e.id, a.key) s
  where empowercare.is_staff() and s.tries_used > 0;
$$;
revoke all on function public.ec_attempt_standings() from public, anon;
grant execute on function public.ec_attempt_standings() to authenticated;

create or replace function public.ec_grant_attempts(p_enrollment_id uuid, p_assessment_key text)
returns void
language plpgsql security definer set search_path = empowercare, pg_temp as $$
declare s record;
begin
  if not empowercare.is_staff() then
    raise exception 'Only staff can give more tries.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text || p_assessment_key, 0));
  select * into s from empowercare.attempt_standing(p_enrollment_id, p_assessment_key);
  -- An open last attempt is not a failure yet.
  if s.passed is null or s.passed or s.tries_used < s.tries_allowed or exists (
       select 1 from empowercare.attempt t where t.enrollment_id = p_enrollment_id
          and t.assessment_key = p_assessment_key and t.status = 'OPEN') then
    raise exception 'This assessment is not locked.' using errcode = '22023';
  end if;
  insert into empowercare.attempt_grant (enrollment_id, assessment_key) values (p_enrollment_id, p_assessment_key);
  insert into empowercare.audit (actor, action, detail, ref)
  values (auth.uid()::text, 'TRIES_GRANTED', 'More tries at ' || p_assessment_key, p_enrollment_id);
end $$;
revoke all on function public.ec_grant_attempts(uuid, text) from public, anon;
grant execute on function public.ec_grant_attempts(uuid, text) to authenticated;
