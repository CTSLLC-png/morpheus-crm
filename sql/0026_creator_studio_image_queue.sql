-- Creator Studio — image queue ("Generate image").
-- Staff describe a picture inside Creator Studio. The cloud image worker
-- (.github/workflows/studio-image.yml) claims the job through studio-agent,
-- makes the picture with an in-house open model, files it in the private asset
-- vault and reports back here. Same access rules as sql/0022:
--   staff (trainer, super_admin)  read jobs, queue a job, cancel a queued job
--   super_admin                   also delete finished history
--   service_role (studio-agent)   claim and finish jobs, via two functions
-- Prompts can hold unreleased story material, so they stay in this table and
-- the vault. The worker never prints them (this repository's logs are public).
-- Requires sql/0016, 0021 and 0022. Re-runnable.

create table if not exists public.studio_image_job (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  prompt        text not null check (char_length(btrim(prompt)) >= 10 and char_length(prompt) <= 1500),
  aspect        text not null default '9:16' check (aspect in ('9:16','16:9','1:1')),
  -- Same seed and prompt give the same picture. Empty: the worker picks one and records it.
  seed          integer check (seed >= 0),
  project_id    uuid references public.studio_project(id) on delete set null,
  status        text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  requested_by  uuid references auth.users(id) default auth.uid(),
  requested_at  timestamptz not null default now(),
  claimed_at    timestamptz,
  finished_at   timestamptz,
  attempts      smallint not null default 0,
  run_url       text check (run_url is null or (run_url ~ '^https://github\.com/\S+$' and char_length(run_url) <= 300)),
  error         text check (char_length(error) <= 2000)
);
comment on table public.studio_image_job is
  'Creator Studio image queue. Staff queue a picture; the cloud image worker claims it through studio-agent, files it in the asset vault and marks it done or failed.';

do $$ begin
  perform public.apply_tenant_scope('studio_image_job', 'studio_project', 'project_id');
end $$;
create index if not exists studio_image_job_status_idx on public.studio_image_job (status, requested_at);

-- ── Flood guard: at most 20 pictures waiting or running per client ──────────
create or replace function public.studio_image_job_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from public.studio_image_job
       where tenant_id = new.tenant_id and status in ('queued','running')) >= 20 then
    raise exception 'The image queue is full (20 open pictures). Wait for some to finish or cancel one.'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.studio_image_job_guard() from public, anon, authenticated;
drop trigger if exists studio_image_job_guard on public.studio_image_job;
create trigger studio_image_job_guard before insert on public.studio_image_job
  for each row execute function public.studio_image_job_guard();

-- Cancelling stamps finished_at (generic trigger function from sql/0022).
drop trigger if exists studio_image_job_touch on public.studio_image_job;
create trigger studio_image_job_touch before update on public.studio_image_job
  for each row execute function public.studio_render_job_touch();

-- ── RLS and column grants ───────────────────────────────────────────────────
alter table public.studio_image_job enable row level security;

drop policy if exists studio_image_job_staff_read on public.studio_image_job;
create policy studio_image_job_staff_read on public.studio_image_job for select to authenticated
  using (public.current_user_role() in ('trainer','super_admin'));
drop policy if exists studio_image_job_staff_insert on public.studio_image_job;
create policy studio_image_job_staff_insert on public.studio_image_job for insert to authenticated
  with check (public.current_user_role() in ('trainer','super_admin') and status = 'queued');
drop policy if exists studio_image_job_staff_cancel on public.studio_image_job;
create policy studio_image_job_staff_cancel on public.studio_image_job for update to authenticated
  using (public.current_user_role() in ('trainer','super_admin') and status = 'queued')
  with check (status = 'cancelled');
drop policy if exists studio_image_job_admin_delete on public.studio_image_job;
create policy studio_image_job_admin_delete on public.studio_image_job for delete to authenticated
  using (public.current_user_role() = 'super_admin' and status in ('done','failed','cancelled'));

revoke all on public.studio_image_job from anon, authenticated;
grant select, delete on public.studio_image_job to authenticated;
grant insert (name, prompt, aspect, seed, project_id, tenant_id) on public.studio_image_job to authenticated;
grant update (status) on public.studio_image_job to authenticated;

-- ── Worker functions (service_role only, called by studio-agent) ────────────
create or replace function public.studio_claim_image_job(p_run_url text default null)
returns setof public.studio_image_job
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_run_url is not null and (p_run_url !~ '^https://github\.com/\S+$' or char_length(p_run_url) > 300) then
    raise exception 'run_url must be a https://github.com/ link' using errcode = 'invalid_parameter_value';
  end if;
  update public.studio_image_job
     set status = 'failed', error = 'Timed out: the image worker stopped reporting.'
   where status = 'running' and claimed_at < now() - interval '2 hours';
  return query
  update public.studio_image_job j
     set status = 'running', claimed_at = now(), attempts = j.attempts + 1, run_url = p_run_url, error = null
   where j.id = (select q.id from public.studio_image_job q
                  where q.status = 'queued' order by q.requested_at, q.id
                  for update skip locked limit 1)
  returning j.*;
end $$;

create or replace function public.studio_finish_image_job(
  p_id uuid, p_ok boolean, p_seed integer default null, p_error text default null)
returns public.studio_image_job
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.studio_image_job;
begin
  update public.studio_image_job
     set status = case when p_ok then 'done' else 'failed' end,
         finished_at = now(),
         seed = coalesce(p_seed, seed),
         error = case when p_ok then null else left(coalesce(nullif(trim(p_error), ''), 'The picture failed.'), 2000) end
   where id = p_id and status = 'running'
  returning * into r;
  if r.id is null then
    raise exception 'image job % is not running', p_id using errcode = 'no_data_found';
  end if;
  return r;
end $$;
revoke execute on function public.studio_claim_image_job(text) from public, anon, authenticated;
revoke execute on function public.studio_finish_image_job(uuid, boolean, integer, text) from public, anon, authenticated;
grant execute on function public.studio_claim_image_job(text) to service_role;
grant execute on function public.studio_finish_image_job(uuid, boolean, integer, text) to service_role;
grant select, insert, update on public.studio_image_job to service_role;
