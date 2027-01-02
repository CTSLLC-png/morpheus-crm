-- Creator Studio image queue: staff can queue and cancel but never fake a
-- finished picture; participants, the public and other clients see nothing;
-- only service_role claims and finishes. Run after the render queue test.
\set ON_ERROR_STOP on
\i sql/0026_creator_studio_image_queue.sql

reset role;
set role anon;
do $$ begin
  perform 1 from public.studio_image_job limit 1;
  raise exception 'anon could read studio_image_job';
exception when insufficient_privilege then null;
end $$;
reset role;

set role authenticated;
select set_config('test.role', 'participant', false), set_config('test.uid', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  insert into public.studio_image_job (name, prompt) values ('x', 'a perfectly valid prompt');
  raise exception 'participant could queue a picture';
exception when insufficient_privilege then null;
end $$;

select set_config('test.role', 'trainer', false), set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
do $$
declare j public.studio_image_job;
begin
  insert into public.studio_image_job (name, prompt, aspect, project_id)
  values ('Test picture', 'a perfectly valid prompt', '9:16', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') returning * into j;
  assert j.status = 'queued' and j.seed is null, 'new picture should be queued';
  assert j.tenant_id = '00000000-0000-0000-0000-0000000000c1', 'picture should be CTS';
  begin insert into public.studio_image_job (name, prompt) values ('x', 'short'); raise exception 'short prompt accepted';
  exception when check_violation then null; end;
  begin insert into public.studio_image_job (name, prompt, aspect) values ('x', 'a perfectly valid prompt', '4:3'); raise exception 'bad shape accepted';
  exception when check_violation then null; end;
  begin insert into public.studio_image_job (name, prompt, status) values ('x', 'a perfectly valid prompt', 'done'); raise exception 'staff set status';
  exception when insufficient_privilege then null; end;
  begin update public.studio_image_job set status = 'done' where id = j.id; raise exception 'staff finished a picture';
  exception when insufficient_privilege or check_violation then null; end;
  begin update public.studio_image_job set prompt = 'a changed valid prompt' where id = j.id; raise exception 'staff rewrote a prompt';
  exception when insufficient_privilege then null; end;
  begin perform public.studio_claim_image_job(null); raise exception 'staff claimed a picture';
  exception when insufficient_privilege then null; end;
  insert into public.studio_image_job (name, prompt) values ('cancel me', 'a perfectly valid prompt') returning * into j;
  update public.studio_image_job set status = 'cancelled' where id = j.id;
  select * into j from public.studio_image_job where id = j.id;
  assert j.status = 'cancelled' and j.finished_at is not null, 'cancel did not stick';
end $$;
reset role;

-- A row in another client must be invisible to CTS staff.
do $$ declare other uuid; begin
  select id into other from core.tenant where slug <> 'cts' limit 1;
  assert other is not null, 'test needs a second tenant';
  insert into public.studio_image_job (name, prompt, tenant_id, status) values ('other client', 'a perfectly valid prompt', other, 'cancelled');
end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.studio_image_job where name = 'other client') = 0, 'CTS staff saw another client''s picture';
end $$;
reset role;

set role service_role;
do $$
declare j public.studio_image_job;
begin
  select * into j from public.studio_claim_image_job('https://github.com/CTSLLC-png/morpheus-crm/actions/runs/1');
  assert j.name = 'Test picture' and j.status = 'running', 'claim returned the wrong picture';
  assert (select count(*) from public.studio_claim_image_job(null)) = 0, 'second claim should find nothing';
  select * into j from public.studio_finish_image_job(j.id, true, 42, null);
  assert j.status = 'done' and j.seed = 42, 'finish did not record the seed';
  begin perform public.studio_finish_image_job(j.id, false, null, 'late'); raise exception 'finished twice';
  exception when no_data_found then null; end;
end $$;
reset role;

set role authenticated;
do $$ begin
  for i in 1..21 loop
    insert into public.studio_image_job (name, prompt) values ('flood ' || i, 'a perfectly valid prompt');
  end loop;
  raise exception 'queue accepted more than 20 open pictures';
exception when check_violation then null;
end $$;
reset role;
\echo 'PASS: Creator Studio image queue'
