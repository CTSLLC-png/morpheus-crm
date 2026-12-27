-- Academy checkpoints — grade on the server (step 1 of 2, additive).
--
-- Before this, the learner's browser downloaded correct_index with every
-- question, worked out its own score and inserted the attempt. A learner could
-- read the answers, or insert a score of 100 without taking the quiz.
--
-- These two functions replace both steps:
--   edu_checkpoint_questions_for_learner  questions and options, no answer key
--   edu_submit_checkpoint                 grades, records the attempt, returns
--                                         the result
-- On a failed attempt the learner is told which questions were wrong but not
-- the right answers, because the retake uses the same questions.
--
-- Safe to apply while the old client is live. Apply sql/0025 once the client
-- that calls these functions is deployed; that is what closes the old route.

create or replace function public.edu_checkpoint_questions_for_learner(p_module_id uuid)
returns table (id uuid, sort_order integer, question text, options jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select q.id, q.sort_order, q.question, q.options
  from public.edu_checkpoint_questions q
  join public.edu_modules m on m.id = q.module_id
  join public.edu_courses c on c.id = m.course_id
  where q.module_id = p_module_id
    and c.is_published and m.status = 'available'
    and public.current_participant_id() is not null
  order by q.sort_order;
$$;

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

  insert into public.edu_checkpoint_attempts (participant_id, module_id, score, passed, answers)
  values (v_participant, p_module_id, v_score, v_passed, v_answers);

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
                            'passed', v_passed, 'results', v_results);
end $$;

revoke all on function public.edu_checkpoint_questions_for_learner(uuid) from public, anon;
revoke all on function public.edu_submit_checkpoint(uuid, jsonb) from public, anon;
grant execute on function public.edu_checkpoint_questions_for_learner(uuid) to authenticated;
grant execute on function public.edu_submit_checkpoint(uuid, jsonb) to authenticated;
