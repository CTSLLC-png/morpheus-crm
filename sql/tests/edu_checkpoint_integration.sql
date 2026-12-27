-- Run after edu_checkpoint_bootstrap.sql, sql/0024 and sql/0025.
create function must_fail(p_sql text, p_state text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlstate <> p_state then raise exception 'wrong error % for: %', sqlstate, p_sql; end if;
    return;
  end;
  raise exception 'should have been refused: %', p_sql;
end $$;
create function answers(p_right int) returns jsonb language sql as $$
  select jsonb_object_agg('00000000-0000-0000-0000-00000000010'||i, case when i <= p_right then 1 else 0 end) from generate_series(1,5) i $$;

set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b1',false);
do $$
declare r jsonb; d1 uuid := '00000000-0000-0000-0000-0000000000d1'; d2 uuid := '00000000-0000-0000-0000-0000000000d2';
begin
  assert (select count(*) from edu_checkpoint_questions) = 0, 'answer key hidden from learners';
  assert (select count(*) from edu_checkpoint_questions_for_learner(d1)) = 5, 'learner gets questions';
  assert (select count(*) from edu_checkpoint_questions_for_learner(d2)) = 0, 'draft course closed';
  perform must_fail(format('insert into edu_checkpoint_attempts(participant_id,module_id,score,passed) values (current_participant_id(),%L,100,true)', d1), '42501');
  perform must_fail('insert into edu_progress(participant_id,lesson_id) values (current_participant_id(),''00000000-0000-0000-0000-0000000000e2'')', '42501');
  insert into edu_progress(participant_id,lesson_id) values (current_participant_id(),'00000000-0000-0000-0000-0000000000e1');
  perform must_fail(format('select edu_submit_checkpoint(%L, ''{}'')', d1), '22023');
  perform must_fail(format('select edu_submit_checkpoint(%L, null)', d1), '22023');
  perform must_fail(format('select edu_submit_checkpoint(%L, %L)', d1, answers(5) || '{"00000000-0000-0000-0000-000000000101": 9}'), '22023');
  perform must_fail(format('select edu_submit_checkpoint(%L, ''{}'')', d2), '42501');

  r := edu_submit_checkpoint(d1, answers(3) || '{"stray": 1}');
  assert (r->>'score')::int = 60 and not (r->>'passed')::boolean, 'fail graded';
  assert r::text not like '%correct_index%' and r::text not like '%explanation%', 'no answers after a fail';
  assert not (select answers ? 'stray' from edu_checkpoint_attempts limit 1), 'stray keys dropped';
  assert (select count(*) from edu_progress) = 1, 'fail does not complete the checkpoint';

  r := edu_submit_checkpoint(d1, answers(4));
  assert (r->>'score')::int = 80 and (r->>'passed')::boolean, '80 passes';
  assert r::text like '%correct_index%', 'answers shown after a pass';
  r := edu_submit_checkpoint(d1, answers(5));
  assert (select count(*) from edu_checkpoint_attempts) = 3, 'attempts recorded';
  assert (select count(*) from edu_progress) = 2, 'pass completes the checkpoint once';
end $$;
select set_config('test.uid','00000000-0000-0000-0000-0000000000b2',false);
do $$ begin
  assert (select count(*) from edu_checkpoint_questions) = 6, 'staff still read the question bank';
  perform must_fail(format('select edu_submit_checkpoint(%L, %L)', '00000000-0000-0000-0000-0000000000d1', answers(5)), '42501');
end $$;
set role anon;
do $$ begin
  perform must_fail('select * from edu_checkpoint_questions_for_learner(''00000000-0000-0000-0000-0000000000d1'')', '42501');
  perform must_fail('select edu_submit_checkpoint(''00000000-0000-0000-0000-0000000000d1'', ''{}'')', '42501');
end $$;
reset role;
select 'edu checkpoint grading: all checks passed' as result;
