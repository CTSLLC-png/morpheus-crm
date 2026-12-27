-- Stand-ins for the EmpowerCare tables, then sql/0027 (twice), then the checks.
-- Run from the repository root, after edu_checkpoint_limit_integration.sql.
\i sql/tests/empowercare_bootstrap.sql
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
  cred := format('insert into empowercare.credential (code,enrollment_id,participant_id,curriculum_version,refresh_due) values (''EC-1'',%L,''00000000-0000-0000-0000-0000000000a1'',''v1'',current_date)', f1);
  perform must_fail(cred, '23514');
  perform try('d1',1,false,0.5);
  perform must_fail(format('select ec_grant_attempts(%L,''d1'')', f1), '22023');
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number, status) values (f1::uuid,'d1',2,'VOID');
  perform try('d1',3,false,0.5);
  insert into empowercare.attempt (enrollment_id, assessment_key, attempt_number) values (f1::uuid,'d1',4);
  perform must_fail('select try(''d1'',5,true,1)', '23514');
  perform must_fail('update empowercare.attempt set status = ''OPEN'' where attempt_number = 2', '23514');
  perform must_fail(format('select ec_grant_attempts(%L,''d1'')', f1), '22023');
  update empowercare.attempt set status = 'SUBMITTED', pass = false, pct = 0.7 where attempt_number = 4;
  perform must_fail(format('insert into empowercare.attempt_grant(enrollment_id,assessment_key) values (%L,''d1'')', f1), '42501');
  perform ec_grant_attempts(f1::uuid, 'd1');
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
  perform must_fail('select ec_grant_attempts(''00000000-0000-0000-0000-0000000000f1'',''d1'')', '42501');
  assert (select count(*) from empowercare.attempt_grant) = 0, 'grants hidden from learners';
end $$;
reset role;
do $$ begin
  assert (select bool_and(remediation_limit = 2) from empowercare.assessment), 'three tries, and re-running does not add more';
  assert (select count(*) from empowercare.audit) = 1, 'grant audited';
end $$;
select 'empowercare limit and credential gate: all checks passed' as result;
