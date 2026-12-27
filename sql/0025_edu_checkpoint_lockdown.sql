-- Academy checkpoints — close the old route (step 2 of 2).
-- Apply only after sql/0024 is applied AND the client that uses its functions
-- is deployed: the older client cannot load or submit a checkpoint after this.
begin;

-- The answer key becomes staff-only ("Staff manage checkpoint questions").
drop policy if exists "Authenticated can read checkpoint questions" on public.edu_checkpoint_questions;

-- Attempts are written only by edu_submit_checkpoint. Reads are unchanged.
drop policy if exists "Participants insert own attempts" on public.edu_checkpoint_attempts;
revoke insert, update, delete, truncate on public.edu_checkpoint_attempts from anon, authenticated;

-- Learners still mark lessons and labs done, but a checkpoint is completed
-- only by passing it.
drop policy if exists "Participants insert own progress" on public.edu_progress;
create policy "Participants insert own progress" on public.edu_progress
  for insert to authenticated
  with check (
    participant_id = public.current_participant_id()
    and exists (select 1 from public.edu_lessons l where l.id = lesson_id and l.kind <> 'checkpoint')
  );

commit;
