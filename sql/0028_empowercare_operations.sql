-- EmpowerCare — make the program runnable, and enforce the rules it states.
--
-- Fixes
--   * Day 3 (hard gate) now blocks Week Two. gate_block() only looked at
--     enrollment.state, and nothing ever set that state.
--   * Pass or fail is worked out here from the score. Staff could type "pass".
--   * Blocked attempts are kept in the audit log. The old audit row was rolled
--     back together with the refusal.
--   * EmpowerCare credentials can be checked on the public verify page.
-- Adds the functions behind the EmpowerCare screen: enroll, waive admission,
-- record scores and hours, issue and revoke, confirm a regulatory reference.
-- Attempts and credentials can now be written only through them.
--
-- Requires sql/0027.

create or replace function empowercare.actor()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select s.full_name from public.staff_profiles s where s.user_id = auth.uid() limit 1), auth.uid()::text, 'system');
$$;
revoke all on function empowercare.actor() from public, anon, authenticated;

create or replace function empowercare.log(p_action text, p_detail text, p_ref uuid)
returns void language sql security definer set search_path = empowercare, pg_temp as $$
  insert into empowercare.audit (actor, action, detail, ref) values (empowercare.actor(), p_action, p_detail, p_ref);
$$;
revoke all on function empowercare.log(text, text, uuid) from public, anon, authenticated;

create or replace function empowercare.gate_block(p_enrollment uuid, p_key text)
returns text
language plpgsql stable security definer set search_path = empowercare, public, core, pg_temp as $$
declare st empowercare.ec_state; d smallint; outstanding text; blockers text;
begin
  select state into st from empowercare.enrollment where id = p_enrollment;
  if st is null then return 'Enrollment not found'; end if;
  select day into d from empowercare.assessment where key = p_key;
  if d is null then return 'Unknown assessment'; end if;

  if st = 'COHORT_EXIT' then return 'Participant has exited the cohort'; end if;

  if d >= 6 then
    select string_agg('Day ' || a.day || ' ' || a.name, ', ' order by a.sort_order) into outstanding
    from empowercare.assessment a
    cross join lateral empowercare.attempt_standing(p_enrollment, a.key) s
    where a.gate_type = 'hard' and a.day < 6 and not s.passed;
    if outstanding is not null then return 'Week Two blocked — not passed: ' || outstanding; end if;
  end if;

  if d = 10 then
    select string_agg('Day ' || a.day, ', ' order by a.sort_order) into outstanding
    from empowercare.assessment a
    cross join lateral empowercare.attempt_standing(p_enrollment, a.key) s
    where a.day < 10 and not s.passed;
    if outstanding is not null then return 'Outstanding modules: ' || outstanding; end if;
  end if;

  if d in (8, 9) then
    select string_agg(b.id, ', ') into blockers from empowercare.cohort_blockers() b;
    if blockers is not null then return 'Stale regulatory references block this day: ' || blockers; end if;
  end if;
  return null;
end $$;
revoke all on function empowercare.gate_block(uuid, text) from public, anon, authenticated;

-- The refusal rolls back anything written here, so auditing it is the job of
-- ec_record_attempt, which refuses by returning rather than raising.
create or replace function empowercare.enforce_gate_on_attempt()
returns trigger
language plpgsql security definer set search_path = empowercare, pg_temp as $$
declare reason text;
begin
  reason := empowercare.gate_block(new.enrollment_id, new.assessment_key);
  if reason is not null then raise exception 'GATE: %', reason; end if;
  return new;
end $$;
revoke all on function empowercare.enforce_gate_on_attempt() from public, anon, authenticated;

create or replace function empowercare.sync_state(p_enrollment uuid)
returns void
language sql security definer set search_path = empowercare, pg_temp as $$
  with s as (
    select a.day, a.gate_type, x.passed, x.tries_used
    from empowercare.assessment a cross join lateral empowercare.attempt_standing(p_enrollment, a.key) x
  ), n as (
    select case
      when exists (select 1 from s where gate_type = 'hard' and day < 6 and not passed and tries_used > 0) then 'WEEK_TWO_BLOCKED'
      when not exists (select 1 from s where day < 10 and not passed) then 'FINAL_PENDING'
      when not exists (select 1 from s where day < 6 and not passed) then 'WEEK_TWO_ACTIVE'
      else 'WEEK_ONE_ACTIVE' end::empowercare.ec_state as st
  )
  update empowercare.enrollment e set state = n.st from n
  where e.id = p_enrollment and e.state is distinct from n.st
    and e.state not in ('COHORT_EXIT', 'CERTIFIED', 'REFRESH_DUE');
$$;
revoke all on function empowercare.sync_state(uuid) from public, anon, authenticated;

create or replace function empowercare.require_staff()
returns void language plpgsql stable security definer set search_path = empowercare, pg_temp as $$
begin
  if not empowercare.is_staff() then
    raise exception 'Only CTS staff can do this.' using errcode = '42501';
  end if;
end $$;
revoke all on function empowercare.require_staff() from public, anon, authenticated;

create or replace function public.ec_grant_waiver(p_participant_id uuid, p_basis text)
returns void language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
declare v_staff uuid;
begin
  perform empowercare.require_staff();
  if length(btrim(coalesce(p_basis, ''))) < 10 then
    raise exception 'Describe the prior experience the waiver is based on.' using errcode = '22023';
  end if;
  select id into v_staff from public.staff_profiles where user_id = auth.uid() limit 1;
  insert into empowercare.admission_waiver (participant_id, basis, approved_by) values (p_participant_id, btrim(p_basis), v_staff);
  perform empowercare.log('WAIVER_GRANTED', btrim(p_basis), p_participant_id);
end $$;

create or replace function public.ec_enroll(p_participant_id uuid, p_cohort_id uuid default null, p_retention_policy_id uuid default null)
returns uuid language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
declare v_id uuid;
begin
  perform empowercare.require_staff();
  insert into empowercare.enrollment (participant_id, cohort_id, retention_policy_id)
  values (p_participant_id, p_cohort_id, p_retention_policy_id) returning id into v_id;
  perform empowercare.log('ENROLLED', null, v_id);
  return v_id;
exception when unique_violation then
  raise exception 'This participant is already enrolled in EmpowerCare.' using errcode = '23505';
end $$;

create or replace function public.ec_record_attempt(p_enrollment_id uuid, p_assessment_key text, p_correct integer, p_autofail boolean default false, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = empowercare, pg_temp as $$
declare a empowercare.assessment; s record; v_block text; v_pct numeric; v_pass boolean; v_n integer;
begin
  perform empowercare.require_staff();
  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text || p_assessment_key, 0));
  select * into a from empowercare.assessment where key = p_assessment_key;
  v_block := empowercare.gate_block(p_enrollment_id, p_assessment_key);
  if v_block is null then
    if p_correct is null or p_correct < 0 or p_correct > a.item_count then
      raise exception 'The score must be between 0 and %.', a.item_count using errcode = '22023';
    end if;
    if p_autofail and length(btrim(coalesce(p_reason, ''))) = 0 then
      raise exception 'Say what caused the automatic fail.' using errcode = '22023';
    end if;
    select * into s from empowercare.attempt_standing(p_enrollment_id, p_assessment_key);
    if s.passed then v_block := 'This assessment is already passed.';
    elsif s.tries_used >= s.tries_allowed then v_block := 'No tries left. Give 3 more tries first.';
    end if;
  end if;
  if v_block is not null then
    perform empowercare.log('BLOCKED', coalesce(p_assessment_key, '?') || ': ' || v_block, p_enrollment_id);
    return jsonb_build_object('blocked', v_block);
  end if;

  v_pct  := p_correct::numeric / a.item_count;
  v_pass := v_pct >= a.threshold and not coalesce(p_autofail, false);
  select coalesce(max(attempt_number), 0) + 1 into v_n from empowercare.attempt
   where enrollment_id = p_enrollment_id and assessment_key = p_assessment_key;
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number, scored_by, status, submitted_at, pass, autofail, pct, reason, scores)
  values (p_enrollment_id, p_assessment_key, v_n, auth.uid(), 'SUBMITTED', now(), v_pass, coalesce(p_autofail, false),
          round(v_pct, 4), nullif(btrim(p_reason), ''), jsonb_build_object('correct', p_correct, 'items', a.item_count));
  perform empowercare.sync_state(p_enrollment_id);
  perform empowercare.log(case when v_pass then 'PASSED' else 'FAILED' end, format('%s: %s of %s', a.name, p_correct, a.item_count), p_enrollment_id);
  return jsonb_build_object('passed', v_pass, 'correct', p_correct, 'items', a.item_count);
end $$;

create or replace function public.ec_record_attendance(p_enrollment_id uuid, p_on_date date, p_hours numeric)
returns void language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
begin
  perform empowercare.require_staff();
  if p_on_date is null or p_on_date > (now() at time zone 'America/New_York')::date then
    raise exception 'Hours cannot be recorded for a future date.' using errcode = '22023';
  end if;
  if p_hours is null or p_hours < 0 or p_hours > 12 then
    raise exception 'Hours must be between 0 and 12.' using errcode = '22023';
  end if;
  insert into empowercare.attendance (enrollment_id, on_date, contact_hours, recorded_by) values (p_enrollment_id, p_on_date, p_hours, auth.uid())
  on conflict (enrollment_id, on_date) do update set contact_hours = excluded.contact_hours, recorded_by = excluded.recorded_by;
  perform empowercare.log('ATTENDANCE', p_on_date || ': ' || p_hours || ' h', p_enrollment_id);
end $$;

create sequence if not exists empowercare.credential_seq;
create or replace function public.ec_issue_credential(p_enrollment_id uuid)
returns text language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
declare e empowercare.enrollment; v_code text;
begin
  perform empowercare.require_staff();
  select * into e from empowercare.enrollment where id = p_enrollment_id for update;
  if e.id is null then raise exception 'Enrollment not found.' using errcode = '22023'; end if;
  if exists (select 1 from empowercare.credential where enrollment_id = e.id) then
    raise exception 'A credential was already issued for this enrollment.' using errcode = '23505';
  end if;
  v_code := 'CTS-ECH-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('empowercare.credential_seq')::text, 6, '0');
  -- trg_credential_requires_passes (sql/0027) refuses this unless all are passed.
  insert into empowercare.credential (code, enrollment_id, participant_id, curriculum_version, issued_by, refresh_due)
  values (v_code, e.id, e.participant_id, e.curriculum_version, auth.uid(), (current_date + interval '12 months')::date);
  update empowercare.enrollment set state = 'CERTIFIED', completed_at = coalesce(completed_at, now()) where id = e.id;
  perform empowercare.log('CREDENTIAL_ISSUED', v_code, e.id);
  return v_code;
end $$;

create or replace function public.ec_revoke_credential(p_code text, p_reason text)
returns void language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
declare v_enrollment uuid;
begin
  perform empowercare.require_staff();
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'Give a reason.' using errcode = '22023'; end if;
  update empowercare.credential set status = 'REVOKED', revoked_reason = btrim(p_reason)
   where code = p_code and status = 'ACTIVE' returning enrollment_id into v_enrollment;
  if v_enrollment is null then raise exception 'No active credential with that code.' using errcode = '22023'; end if;
  perform empowercare.log('CREDENTIAL_REVOKED', p_code || ': ' || btrim(p_reason), v_enrollment);
end $$;

create or replace function public.ec_confirm_reference(p_id text, p_note text)
returns void language plpgsql security definer set search_path = empowercare, public, pg_temp as $$
begin
  perform empowercare.require_staff();
  if length(btrim(coalesce(p_note, ''))) < 10 then
    raise exception 'Say which version you checked and what, if anything, changed.' using errcode = '22023';
  end if;
  update empowercare.regulatory_ref set last_verified = current_date, verified_by = empowercare.actor(),
         review_by = (current_date + interval '1 year')::date, change_note = btrim(p_note) where id = p_id;
  if not found then raise exception 'Unknown reference.' using errcode = '22023'; end if;
  perform empowercare.log('REFERENCE_CONFIRMED', p_id || ': ' || btrim(p_note), null);
end $$;

-- Everything the screen shows, in one call.
create or replace function public.ec_roster()
returns jsonb language plpgsql stable security definer set search_path = empowercare, public, pg_temp as $$
begin
  perform empowercare.require_staff();
  return jsonb_build_object(
    'enrollments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', p.full_name, 'cts_id', p.cts_id, 'state', e.state, 'enrolled_at', e.enrolled_at,
        'hours', (select coalesce(sum(contact_hours), 0) from empowercare.attendance t where t.enrollment_id = e.id),
        'credential', (select jsonb_build_object('code', c.code, 'status', c.status, 'issued_at', c.issued_at, 'refresh_due', c.refresh_due)
                         from empowercare.credential c where c.enrollment_id = e.id),
        'assessments', (select jsonb_agg(jsonb_build_object('key', a.key, 'passed', s.passed, 'tries_used', s.tries_used,
              'tries_allowed', s.tries_allowed, 'locked', not s.passed and s.tries_used >= s.tries_allowed,
              'blocked', case when s.passed then null else empowercare.gate_block(e.id, a.key) end) order by a.sort_order)
            from empowercare.assessment a cross join lateral empowercare.attempt_standing(e.id, a.key) s)
      ) order by e.enrolled_at desc) from empowercare.enrollment e join public.participants p on p.id = e.participant_id), '[]'),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'cts_id', p.cts_id, 'eligible', s.eligible, 'basis', s.basis) order by p.full_name)
        from public.participants p cross join lateral empowercare.admission_status(p.id) s
        where not exists (select 1 from empowercare.enrollment e where e.participant_id = p.id)), '[]'),
    'cohorts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from public.cohorts), '[]'),
    'policies', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'years', retain_years) order by name) from empowercare.retention_policy), '[]'),
    'references', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'topic', r.topic, 'source', r.source, 'days', r.days,
        'last_verified', r.last_verified, 'review_by', r.review_by, 'status', empowercare.ref_status(r.review_by)) order by r.review_by, r.id) from empowercare.regulatory_ref r), '[]'));
end $$;

do $$ declare f text; begin
  foreach f in array array['ec_grant_waiver(uuid,text)','ec_enroll(uuid,uuid,uuid)','ec_record_attempt(uuid,text,integer,boolean,text)',
    'ec_record_attendance(uuid,date,numeric)','ec_issue_credential(uuid)','ec_revoke_credential(text,text)','ec_confirm_reference(text,text)','ec_roster()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke insert, update, delete on empowercare.attempt, empowercare.credential from anon, authenticated;

-- Public verify page: Academy credentials as before, plus EmpowerCare.
create or replace function public.edu_verify_credential(p_code text)
returns table (credential_code text, holder_name text, credential_name text, issuer_org text, issued_at timestamptz, expires_at timestamptz, status text, disclaimer text)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.credential_code, c.holder_name, c.credential_name, c.issuer_org, c.issued_at, c.expires_at,
         case when c.status = 'active' and c.expires_at is not null and c.expires_at < now() then 'expired' else c.status end,
         co.disclaimer
  from public.edu_credentials c left join public.edu_courses co on co.id = c.course_id
  where upper(c.credential_code) = upper(trim(p_code))
  union all
  select c.code, p.full_name, 'Health Insurance Contact Center Specialist', 'CTS LLC', c.issued_at,
         (c.refresh_due + time '12:00') at time zone 'America/New_York',
         case when c.status = 'ACTIVE' and c.refresh_due < current_date then 'expired' else lower(c.status) end,
         null
  from empowercare.credential c join public.participants p on p.id = c.participant_id
  where upper(c.code) = upper(trim(p_code));
$$;
