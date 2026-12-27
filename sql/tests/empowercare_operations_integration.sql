-- Run after sql/0028. Walks one learner from admission to a verified credential.
insert into empowercare.assessment (key, day, name, item_count, threshold, gate_type, remediation_limit, sort_order) values
  ('d3',3,'Caller authentication',8,1,'hard',2,3), ('d8',8,'Appeals',10,0.8,'soft',2,8), ('dx',10,'Final exam',10,0.8,'soft',2,10);
insert into empowercare.regulatory_ref (id, topic, days, review_by) values ('REG-X','Marketing rules',array[9],current_date - 1);
insert into participants (id, user_id, full_name) values ('00000000-0000-0000-0000-0000000000a9', null, 'Pat Learner');
create function rec(e uuid, k text, n int, af boolean default false, why text default null) returns jsonb language sql as $$ select ec_record_attempt(e, k, n, af, why) $$;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b2',false);
do $$
declare p uuid := '00000000-0000-0000-0000-0000000000a9'; e uuid; r jsonb; code text;
begin
  perform must_fail(format('select ec_enroll(%L)', p), '23514');
  perform must_fail(format('select ec_grant_waiver(%L,''short'')', p), '22023');
  assert (select not (c->>'eligible')::boolean from jsonb_array_elements(ec_roster()->'candidates') c where c->>'id' = p::text), 'not eligible yet';
  perform ec_grant_waiver(p, 'Four years at a health plan call center');
  e := ec_enroll(p);
  perform must_fail(format('select ec_enroll(%L)', p), '23505');
  perform must_fail(format('insert into empowercare.attempt(enrollment_id,assessment_key,attempt_number,status,pass) values (%L,''d1'',1,''SUBMITTED'',true)', e), '42501');
  perform must_fail(format('insert into empowercare.credential(code,enrollment_id,participant_id,curriculum_version,refresh_due) values (''X'',%L,%L,''v'',current_date)', e, p), '42501');

  assert (rec(e,'d1',7)->>'passed')::boolean = false, '7 of 10 fails';
  assert (rec(e,'d1',10,true,'Read a member ID aloud')->>'passed')::boolean = false, 'auto-fail beats the score';
  perform must_fail(format('select rec(%L,''d1'',10,true)', e), '22023');
  perform must_fail(format('select rec(%L,''d1'',11)', e), '22023');
  assert (rec(e,'d1',8)->>'passed')::boolean, '8 of 10 passes';
  assert rec(e,'d1',8)->>'blocked' like '%already passed%', 'closed once passed';
  assert (rec(e,'d2',10)->>'passed')::boolean, 'd2';

  assert rec(e,'d8',10)->>'blocked' like 'Week Two blocked%', 'day 3 gate blocks before it is attempted';
  perform rec(e,'d3',7);
  assert (select state from empowercare.enrollment where id = e) = 'WEEK_TWO_BLOCKED', 'state follows the gate';
  perform rec(e,'d3',7); perform rec(e,'d3',7);
  assert rec(e,'d3',8)->>'blocked' like 'No tries left%', 'three tries';
  perform ec_grant_attempts(e, 'd3');
  assert (rec(e,'d3',8)->>'passed')::boolean, 'passes after a grant';
  assert (select state from empowercare.enrollment where id = e) = 'WEEK_TWO_ACTIVE', 'week two opens';

  assert rec(e,'dx',10)->>'blocked' like 'Outstanding modules%', 'final waits for day 8';
  assert rec(e,'d8',9)->>'blocked' like 'Stale%REG-X%', 'stale reference blocks day 8';
  perform must_fail('select ec_confirm_reference(''REG-X'','''')', '22023');
  perform ec_confirm_reference('REG-X', 'Checked the current contract year text');
  perform rec(e,'d8',9);
  assert (select state from empowercare.enrollment where id = e) = 'FINAL_PENDING', 'final pending';
  perform must_fail(format('select ec_issue_credential(%L)', e), '23514');
  perform rec(e,'dx',8);

  perform ec_record_attendance(e, current_date - 1, 8); perform ec_record_attendance(e, current_date - 1, 6);
  perform must_fail(format('select ec_record_attendance(%L, current_date + 3, 8)', e), '22023');
  assert (select (x->>'hours')::numeric from jsonb_array_elements(ec_roster()->'enrollments') x where x->>'id' = e::text) = 6, 'same day replaces';

  code := ec_issue_credential(e);
  perform must_fail(format('select ec_issue_credential(%L)', e), '23505');
  assert (select state from empowercare.enrollment where id = e) = 'CERTIFIED', 'certified';
  perform set_config('test.code', code, false);
  assert (select count(*) from empowercare.audit where action = 'BLOCKED') >= 5, 'blocked attempts are logged';
  assert (select bool_and(actor = 'Test Trainer') from empowercare.audit where action = 'BLOCKED'), 'with who did it';
end $$;
set role anon;
do $$ begin
  assert (select status = 'active' and holder_name = 'Pat Learner' from edu_verify_credential(lower(current_setting('test.code')))), 'publicly verifiable';
  perform must_fail('select ec_roster()', '42501');
end $$;
set role authenticated;
do $$ begin
  perform must_fail(format('select ec_revoke_credential(%L,'''')', current_setting('test.code')), '22023');
  perform ec_revoke_credential(current_setting('test.code'), 'Issued in error');
  assert (select status from edu_verify_credential(current_setting('test.code'))) = 'revoked', 'revocation shows';
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b1',false);
do $$ begin
  perform must_fail('select ec_roster()', '42501');
  perform must_fail('select ec_record_attempt(gen_random_uuid(),''d1'',10)', '42501');
end $$;
reset role;
select 'empowercare operations: all checks passed' as result;
