-- Run after edu_checkpoint_integration.sql (participant a1 has passed) and sql/0026.
insert into edu_modules (id, course_id, status, sort_order) values ('00000000-0000-0000-0000-0000000000d3','00000000-0000-0000-0000-0000000000c1','outline',2);
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b3',false);
do $$
declare r jsonb; d1 uuid := '00000000-0000-0000-0000-0000000000d1'; a2 uuid := '00000000-0000-0000-0000-0000000000a2'; i int;
begin
  assert (edu_my_checkpoint_standing(d1)->>'tries_left')::int = 3, 'starts with 3';
  perform must_fail(format('select edu_submit_checkpoint(%L, ''{}'')', d1), '22023');
  assert (edu_my_checkpoint_standing(d1)->>'tries_left')::int = 3, 'a refused submit costs nothing';
  for i in 1..3 loop
    r := edu_submit_checkpoint(d1, answers(3));
    assert (r->>'tries_left')::int = 3 - i, 'counts down';
  end loop;
  perform must_fail(format('select edu_submit_checkpoint(%L, %L)', d1, answers(5)), '22023');
  perform must_fail(format('select edu_grant_checkpoint_tries(%L, %L)', a2, d1), '42501');
  perform must_fail(format('insert into edu_checkpoint_grant(participant_id,module_id) values (%L,%L)', a2, d1), '42501');
  perform must_fail(format('select edu_checkpoint_standing(%L, %L)', a2, d1), '42501');
  assert (select count(*) from edu_checkpoint_grant) = 0, 'grants hidden from learners';
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b2',false);
do $$ begin
  perform must_fail('insert into edu_credentials(participant_id,course_id) values (''00000000-0000-0000-0000-0000000000a2'',''00000000-0000-0000-0000-0000000000c1'')', '23514');
  perform edu_grant_checkpoint_tries('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000d1');
  perform must_fail('select edu_grant_checkpoint_tries(''00000000-0000-0000-0000-0000000000a2'',''00000000-0000-0000-0000-0000000000d1'')', '22023');
  assert (select granted_by from edu_checkpoint_grant) = auth.uid(), 'grant records who gave it';
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b3',false);
do $$ declare d1 uuid := '00000000-0000-0000-0000-0000000000d1'; begin
  assert (edu_my_checkpoint_standing(d1)->>'tries_left')::int = 3, 'grant restores 3';
  assert (edu_submit_checkpoint(d1, answers(5))->>'passed')::boolean, 'passes after grant';
  perform must_fail(format('select edu_submit_checkpoint(%L, %L)', d1, answers(5)), '22023');
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b2',false);
do $$ begin
  insert into edu_credentials(participant_id,course_id) values ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000c1');
  perform must_fail('insert into edu_credentials(course_id) values (''00000000-0000-0000-0000-0000000000c1'')', '23514');
  update edu_credentials set status = 'revoked';
  update edu_credentials set status = 'active';
  -- Reassigning a credential to someone who has not passed is refused too.
  perform must_fail('update edu_credentials set participant_id = ''00000000-0000-0000-0000-0000000000ff''', '23514');
end $$;
reset role;
-- Deleting a course must still be possible.
update edu_credentials set course_id = null;
select 'edu attempt limit and credential gate: all checks passed' as result;
