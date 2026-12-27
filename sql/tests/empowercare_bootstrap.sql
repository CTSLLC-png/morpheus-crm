-- Disposable copies of the EmpowerCare tables, rules and grants as they were
-- in production before sql/0027. Run after edu_checkpoint_bootstrap.sql.
create schema core; create schema empowercare; grant usage on schema empowercare to authenticated;
create type empowercare.ec_state as enum ('ENROLLED','WEEK_ONE_ACTIVE','WEEK_TWO_BLOCKED','WEEK_TWO_ACTIVE','FINAL_PENDING','CERTIFIED','COHORT_EXIT','REFRESH_DUE');
create type empowercare.attempt_status as enum ('OPEN','SUBMITTED','VOID');
create type empowercare.gate_type as enum ('none','soft','hard');
create type empowercare.ref_status as enum ('CURRENT','REVIEW_DUE','STALE');
create table staff_profiles (id uuid primary key default gen_random_uuid(), user_id uuid, full_name text);
insert into staff_profiles (user_id, full_name) select id, 'Test Trainer' from staff_users;
create table cohorts (id uuid primary key default gen_random_uuid(), name text);
create function empowercare.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from staff_users where id = auth.uid()) $$;
create table empowercare.assessment (key text primary key, day smallint not null, name text not null, item_count smallint not null, threshold numeric not null, gate_type empowercare.gate_type not null default 'none', remediation_limit smallint not null default 1, sort_order smallint not null);
create table empowercare.retention_policy (id uuid primary key default gen_random_uuid(), name text, retain_years smallint);
create table empowercare.regulatory_ref (id text primary key, topic text not null, source text, days smallint[] not null, last_verified date, verified_by text, review_by date not null, material_change boolean not null default false, change_note text);
create table empowercare.admission_waiver (id uuid primary key default gen_random_uuid(), participant_id uuid not null, basis text not null, approved_by uuid not null, approved_at timestamptz not null default now(), expires_at timestamptz, revoked_at timestamptz);
create table empowercare.enrollment (id uuid primary key default gen_random_uuid(), participant_id uuid not null, cohort_id uuid, state empowercare.ec_state not null default 'WEEK_ONE_ACTIVE', curriculum_version text not null default 'EmpowerCare v1', retention_policy_id uuid, enrolled_at timestamptz not null default now(), completed_at timestamptz, admission_basis text, admission_waiver_id uuid, unique (participant_id, curriculum_version));
create table empowercare.attempt (id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references empowercare.enrollment, assessment_key text not null references empowercare.assessment, attempt_number smallint not null, scored_by uuid, status empowercare.attempt_status not null default 'OPEN', opened_at timestamptz not null default now(), submitted_at timestamptz, pass boolean, autofail boolean, pct numeric, reason text, scores jsonb, meta jsonb, unique (enrollment_id, assessment_key, attempt_number));
create table empowercare.credential (code text primary key, enrollment_id uuid not null unique references empowercare.enrollment, participant_id uuid not null, curriculum_version text not null, issued_at timestamptz not null default now(), issued_by uuid, status text not null default 'ACTIVE' check (status in ('ACTIVE','EXPIRED','REVOKED')), refresh_due date not null, revoked_reason text);
create table empowercare.attendance (id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references empowercare.enrollment, on_date date not null, contact_hours numeric not null check (contact_hours between 0 and 12), recorded_by uuid, unique (enrollment_id, on_date));
create table empowercare.audit (id bigserial primary key, at timestamptz not null default now(), actor text, role text, action text not null, detail text, ref uuid);
grant select, insert, update on all tables in schema empowercare to authenticated;

create function empowercare.has_clearcall_credential(p_participant_id uuid) returns boolean language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.edu_credentials ec join public.edu_courses c on c.id = ec.course_id
     where ec.participant_id = p_participant_id and c.code = 'CLEARCALL-CSR' and coalesce(ec.status,'active') = 'active' and (ec.expires_at is null or ec.expires_at > now())) $$;
create function empowercare.admission_status(p_participant_id uuid) returns table (eligible boolean, basis text, credentialed boolean, waiver_id uuid) language sql stable security definer set search_path to 'empowercare','public','pg_temp' as $$
  with cred as (select empowercare.has_clearcall_credential(p_participant_id) as ok),
  waiver as (select w.id from empowercare.admission_waiver w where w.participant_id = p_participant_id and w.revoked_at is null and (w.expires_at is null or w.expires_at > now()) order by w.approved_at desc limit 1)
  select (select ok from cred) or (select id from waiver) is not null,
    case when (select ok from cred) then 'CLEARCALL_GRADUATE' when (select id from waiver) is not null then 'PRIOR_EXPERIENCE_WAIVER' else 'NOT_ELIGIBLE' end,
    (select ok from cred), (select id from waiver) $$;
create function empowercare.enforce_admission() returns trigger language plpgsql security definer set search_path to 'empowercare','public','pg_temp' as $$
declare s record; begin
  select * into s from empowercare.admission_status(new.participant_id);
  if not s.eligible then raise exception 'cannot be enrolled in EmpowerCare' using errcode = '23514'; end if;
  new.admission_basis := s.basis; new.admission_waiver_id := s.waiver_id; return new; end $$;
create trigger trg_enforce_admission before insert or update of participant_id on empowercare.enrollment for each row execute function empowercare.enforce_admission();
create function empowercare.ref_status(review date) returns empowercare.ref_status language sql immutable set search_path to 'empowercare' as $$
  select case when review < current_date then 'STALE'::empowercare.ref_status when review < current_date + 60 then 'REVIEW_DUE'::empowercare.ref_status else 'CURRENT'::empowercare.ref_status end $$;
create function empowercare.cohort_blockers() returns table (id text, topic text, review_by date) language sql stable set search_path to 'public','empowercare' as $$
  select r.id, r.topic, r.review_by from empowercare.regulatory_ref r where empowercare.ref_status(r.review_by) = 'STALE' and (r.days && array[8,9]::smallint[]) $$;
create function empowercare.gate_block(p_enrollment uuid, p_key text) returns text language sql as $$ select null::text $$;
create function empowercare.enforce_gate_on_attempt() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger trg_enforce_gate before insert on empowercare.attempt for each row execute function empowercare.enforce_gate_on_attempt();
create function empowercare.lock_submitted_attempt() returns trigger language plpgsql as $$ begin
  if tg_op = 'DELETE' or old.status = 'SUBMITTED' then raise exception 'immutable'; end if; return new; end $$;
create trigger trg_lock_attempt before delete or update on empowercare.attempt for each row execute function empowercare.lock_submitted_attempt();

insert into empowercare.assessment (key, day, name, item_count, threshold, sort_order) values ('d1',1,'Regulator',10,0.8,1),('d2',2,'HIPAA',10,1,2);
insert into empowercare.admission_waiver (participant_id, basis, approved_by) values ('00000000-0000-0000-0000-0000000000a1','prior work', gen_random_uuid());
insert into empowercare.enrollment (id, participant_id) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1');
