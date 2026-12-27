-- Stand-ins for the EmpowerCare tables, then sql/0027 (twice), then the checks.
-- Run from the repository root, after edu_checkpoint_limit_integration.sql.
create schema empowercare; grant usage on schema empowercare to authenticated;
create type empowercare.ec_state as enum ('WEEK_ONE_ACTIVE','COHORT_EXIT');
create type empowercare.attempt_status as enum ('OPEN','SUBMITTED','VOID');
create function empowercare.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from staff_users where id = auth.uid()) $$;
create table empowercare.assessment (key text primary key, name text not null, threshold numeric not null, remediation_limit smallint not null default 1, sort_order smallint not null);
create table empowercare.enrollment (id uuid primary key, participant_id uuid not null, state empowercare.ec_state not null default 'WEEK_ONE_ACTIVE');
create table empowercare.attempt (id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references empowercare.enrollment, assessment_key text not null references empowercare.assessment, attempt_number smallint not null, status empowercare.attempt_status not null default 'OPEN', pass boolean, autofail boolean, pct numeric, unique (enrollment_id, assessment_key, attempt_number));
create table empowercare.credential (code text primary key, enrollment_id uuid not null unique references empowercare.enrollment, participant_id uuid not null, status text not null default 'ACTIVE');
create table empowercare.audit (id bigserial primary key, actor text, action text not null, detail text, ref uuid);
grant select, insert, update on empowercare.attempt, empowercare.credential, empowercare.enrollment to authenticated;
insert into empowercare.assessment values ('d1','Regulator',0.8,1,1),('d2','HIPAA',1,1,2);
insert into empowercare.enrollment values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000a1');
\i sql/0027_empowercare_attempt_limit_and_credential_gate.sql
\i sql/0027_empowercare_attempt_limit_and_credential_gate.sql

create function try(p_key text, p_n int, p_pass boolean, p_pct numeric, p_auto boolean default false) returns void language sql as $$
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number, status, pass, pct, autofail)
  values ('00000000-0000-0000-0000-0000000000f1', p_key, p_n, 'SUBMITTED', p_pass, p_pct, p_auto) $$;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b2',false);
do $$
declare f1 text := '00000000-0000-0000-0000-0000000000f1'; cred text;
begin
  cred := format('insert into empowercare.credential values (''EC-1'',%L,''00000000-0000-0000-0000-0000000000a1'')', f1);
  perform must_fail(cred, '23514');
  perform try('d1',1,false,0.5);
  perform must_fail(format('select ec_grant_attempts(%L,''d1'')', f1), '22023');
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number, status) values (f1::uuid,'d1',2,'VOID');
  perform try('d1',3,false,0.5);
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number) values (f1::uuid,'d1',4);
  perform must_fail('select try(''d1'',5,true,1)', '23514');
  perform must_fail('update empowercare.attempt set status = ''OPEN'' where attempt_number = 2', '23514');
  perform must_fail(format('select ec_grant_attempts(%L,''d1'')', f1), '22023');
  assert (select not locked from ec_attempt_standings() where assessment_key = 'd1'), 'not locked while being scored';
  update empowercare.attempt set status = 'SUBMITTED', pass = false, pct = 0.7 where attempt_number = 4;
  assert (select locked from ec_attempt_standings() where assessment_key = 'd1'), 'locked after the last failure';
  perform must_fail(format('insert into empowercare.attempt_grant(enrollment_id,assessment_key) values (%L,''d1'')', f1), '42501');
  perform ec_grant_attempts(f1::uuid, 'd1');
  assert (select tries_used = 3 and tries_allowed = 6 from ec_attempt_standings() where assessment_key = 'd1'), 'grant adds 3';
  perform try('d1',5,true,0.8);
  perform must_fail('select try(''d1'',6,true,1)', '23514');
  -- Marked pass, but below the threshold or auto-failed: does not count.
  perform try('d2',1,true,0.9);
  perform try('d2',2,true,1,true);
  perform must_fail(cred, '23514');
  perform try('d2',3,true,1);
  perform must_fail(replace(cred, 'a1', 'a2'), '23514');
  execute cred;
  update empowercare.credential set status = 'REVOKED';
  update empowercare.credential set status = 'ACTIVE';
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b1',false);
do $$ begin
  assert (select count(*) from ec_attempt_standings()) = 0, 'learners see no standings';
  perform must_fail('select ec_grant_attempts(''00000000-0000-0000-0000-0000000000f1'',''d1'')', '42501');
  assert (select count(*) from empowercare.attempt_grant) = 0, 'grants hidden from learners';
end $$;
reset role;
do $$ begin
  assert (select bool_and(remediation_limit = 2) from empowercare.assessment), 'three tries, and re-running does not add more';
  assert (select count(*) from empowercare.audit) = 1, 'grant audited';
end $$;
select 'empowercare limit and credential gate: all checks passed' as result;
