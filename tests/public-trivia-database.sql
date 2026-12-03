-- Run after applying all project migrations to a local database.
\set ON_ERROR_STOP on
begin;

insert into public.experiments (id, title, slug, field_slug, hook, difficulty, est_minutes)
values ('43a97457-c932-47c4-a60f-4bcc671978a5', 'Test', 'public-trivia-test', 'fisika', 'Test', 'mudah', 1);

insert into public.trivia_questions (id, prompt, explanation, level, status, experiment_id, published_at, field_slug)
values
  ('888987ed-ff16-4a67-b74a-eed2794fac0f', 'General', 'General feedback', 2, 'published', null, now(), 'fisika'),
  ('385f83c4-382f-4023-8c43-20562df0202a', 'Linked', 'Linked feedback', 1, 'published', '43a97457-c932-47c4-a60f-4bcc671978a5', now(), null),
  ('dceda679-0bcf-40f5-9a3a-45c9b8768d74', 'Draft', 'Draft feedback', 1, 'draft', null, null, 'kimia');

insert into public.trivia_options (id, question_id, order_index, label, is_correct)
values
  ('a4c80b23-177e-4f12-ba8f-d23cfbbb57ba', '888987ed-ff16-4a67-b74a-eed2794fac0f', 1, 'Second', false),
  ('b2316ef1-c34f-43d0-8dc1-e7caaf2a79c1', '888987ed-ff16-4a67-b74a-eed2794fac0f', 0, 'First', true),
  ('716dc8e8-316b-4e2b-a6c1-fb1669268efb', '385f83c4-382f-4023-8c43-20562df0202a', 0, 'Linked option', true),
  ('acf5ac3d-c6b5-4a95-9c3b-08797cc9f3c3', 'dceda679-0bcf-40f5-9a3a-45c9b8768d74', 0, 'Draft option', true);

set local role anon;

do $$
declare
  general_id constant uuid := '888987ed-ff16-4a67-b74a-eed2794fac0f';
  linked_id constant uuid := '385f83c4-382f-4023-8c43-20562df0202a';
  draft_id constant uuid := 'dceda679-0bcf-40f5-9a3a-45c9b8768d74';
  linked_option constant uuid := '716dc8e8-316b-4e2b-a6c1-fb1669268efb';
  draft_option constant uuid := 'acf5ac3d-c6b5-4a95-9c3b-08797cc9f3c3';
begin
  assert not has_table_privilege(current_user, 'public.trivia_options', 'select');
  assert not has_table_privilege(current_user, 'public.trivia_questions', 'select');
  assert not has_function_privilege(current_user, 'public.save_trivia(jsonb)', 'execute');

  assert (select to_jsonb(q)
      = '{"id":"888987ed-ff16-4a67-b74a-eed2794fac0f","prompt":"General","field_slug":"fisika","level":2,"options":[{"id":"b2316ef1-c34f-43d0-8dc1-e7caaf2a79c1","label":"First"},{"id":"a4c80b23-177e-4f12-ba8f-d23cfbbb57ba","label":"Second"}]}'::jsonb
    from public.list_general_trivia() q where q.id = general_id);
  assert not exists (select from public.list_general_trivia() q where q.id in (linked_id, draft_id));
  assert (select correct and explanation = 'General feedback'
    from public.check_general_trivia(general_id, 'b2316ef1-c34f-43d0-8dc1-e7caaf2a79c1'));
  assert (select not correct and explanation = 'General feedback'
    from public.check_general_trivia(general_id, 'a4c80b23-177e-4f12-ba8f-d23cfbbb57ba'));
  assert not exists (select from public.check_general_trivia(general_id, linked_option));
  assert not exists (select from public.check_general_trivia(linked_id, linked_option));
  assert not exists (select from public.check_general_trivia(draft_id, draft_option));
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"app_metadata":{"role":"admin"}}';

do $$
declare
  question_id uuid;
  revision timestamptz;
  payload jsonb := '{"prompt":"Subject change","explanation":"Feedback","level":2,"options":[{"label":"Yes","is_correct":true},{"label":"No","is_correct":false}]}'::jsonb;
begin
  select saved.id, saved.updated_at into strict question_id, revision
    from public.save_trivia(payload || '{"status":"draft","field_slug":"fisika","xp_reward":20,"points_reward":3}') saved;
  assert (select q.field_slug = 'fisika' and q.xp_reward = 20 and q.points_reward = 3 from public.trivia_questions q where q.id = question_id);
  assert not exists (select from public.list_general_trivia() q where q.id = question_id);

  payload := payload || jsonb_build_object('id', question_id, 'status', 'published');
  select saved.updated_at into strict revision
    from public.save_trivia(payload || jsonb_build_object('expected_updated_at', revision)) saved;
  assert exists (select from public.list_general_trivia() q where q.id = question_id and q.field_slug = 'fisika');

  select saved.updated_at into strict revision
    from public.save_trivia(payload || jsonb_build_object('expected_updated_at', revision, 'field_slug', 'kimia')) saved;
  assert not exists (select from public.list_general_trivia() q where q.id = question_id and q.field_slug = 'fisika');
  assert exists (select from public.list_general_trivia() q where q.id = question_id and q.field_slug = 'kimia');
  assert (select q.xp_reward = 20 and q.points_reward = 3 from public.trivia_questions q where q.id = question_id);

  perform public.save_trivia(payload || jsonb_build_object(
    'expected_updated_at', revision, 'field_slug', 'kimia',
    'experiment_id', '43a97457-c932-47c4-a60f-4bcc671978a5'
  ));
  assert (select q.field_slug is null from public.trivia_questions q where q.id = question_id);
  assert not exists (select from public.list_general_trivia() q where q.id = question_id);
end;
$$;

rollback;
