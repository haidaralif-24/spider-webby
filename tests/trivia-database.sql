-- Run against a local Supabase database with the project migrations applied.
\set ON_ERROR_STOP on
begin;

insert into public.experiments (id, title, slug, field_slug, hook, difficulty, est_minutes)
values ('4a91426a-6984-4782-8069-d67b34b315c3', 'Test', 'trivia-test-experiment', 'fisika', 'Test', 'mudah', 1);

set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","app_metadata":{"role":"admin"}}';

do $$
declare
  saved_question_id uuid;
  revision timestamptz;
  saved_revision timestamptz;
  question jsonb := jsonb_build_object(
    'prompt', '', 'explanation', '', 'level', 1, 'status', 'draft', 'options', jsonb_build_array(),
    'experiment_id', '4a91426a-6984-4782-8069-d67b34b315c3'
  );
begin
  select saved.id, saved.updated_at into saved_question_id, revision from public.save_trivia(question) saved;
  assert saved_question_id is not null;

  begin
    perform public.save_trivia(question || jsonb_build_object(
      'id', saved_question_id, 'expected_updated_at', revision, 'status', 'published'
    ));
    raise exception 'Incomplete question was published';
  exception when check_violation then
    null;
  end;
  assert (select q.status = 'draft' from public.trivia_questions q where q.id = saved_question_id);

  select saved.updated_at into saved_revision from public.save_trivia(question || jsonb_build_object(
    'id', saved_question_id, 'expected_updated_at', revision,
    'status', 'published', 'prompt', 'What happens to warmed ice?', 'explanation', 'Warmed ice melts.',
    'options', jsonb_build_array(
      jsonb_build_object('label', 'It freezes', 'is_correct', false),
      jsonb_build_object('label', 'It melts', 'is_correct', true)
    )
  )) saved;

  assert saved_revision > revision;
  assert (select array_agg(o.is_correct order by o.order_index) = array[false, true]
    from public.trivia_options o where o.question_id = saved_question_id);

  begin
    perform public.save_trivia(question || jsonb_build_object('id', saved_question_id, 'expected_updated_at', revision));
    raise exception 'Stale edit was accepted';
  exception when sqlstate 'PT409' then
    null;
  end;

  begin
    perform public.delete_trivia(saved_question_id, revision);
    raise exception 'Stale deletion was accepted';
  exception when sqlstate 'PT409' then
    null;
  end;

  begin
    perform public.save_trivia(question || jsonb_build_object(
      'id', saved_question_id, 'expected_updated_at', saved_revision,
      'status', 'published', 'prompt', 'Question', 'explanation', 'Explanation',
      'options', '[{"label":"Yes","is_correct":true},{"label":" yes ","is_correct":false}]'::jsonb
    ));
    raise exception 'Duplicate choices were published';
  exception when check_violation then
    null;
  end;

  assert (select array_agg(o.label order by o.order_index) = array['It freezes', 'It melts']
    from public.trivia_options o where o.question_id = saved_question_id);

  begin
    delete from public.experiments e where e.id = '4a91426a-6984-4782-8069-d67b34b315c3';
    raise exception 'Experiment with linked trivia was deleted';
  exception when foreign_key_violation then
    null;
  end;

  perform set_config('test.trivia_question_id', saved_question_id::text, true);
  perform set_config('test.trivia_revision', saved_revision::text, true);
end;
$$;

set local request.jwt.claims = '{"role":"authenticated","user_metadata":{"role":"admin"}}';

do $$
begin
  assert not has_table_privilege(current_user, 'public.trivia_questions', 'insert');
  assert not has_table_privilege(current_user, 'public.trivia_options', 'update');
  assert not exists (select 1 from public.trivia_questions q where q.id = current_setting('test.trivia_question_id')::uuid);
  assert not exists (
    select o.is_correct from public.trivia_options o where o.question_id = current_setting('test.trivia_question_id')::uuid
  );

  begin
    perform public.save_trivia('{}');
    raise exception 'Non-admin saved trivia';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.delete_trivia(current_setting('test.trivia_question_id')::uuid, current_setting('test.trivia_revision')::timestamptz);
    raise exception 'Non-admin deleted trivia';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

set local role anon;
do $$
begin
  assert not has_table_privilege(current_user, 'public.trivia_options', 'select');
  assert not has_function_privilege(current_user, 'public.save_trivia(jsonb)', 'execute');
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","app_metadata":{"role":"admin"}}';
select public.delete_trivia(current_setting('test.trivia_question_id')::uuid, current_setting('test.trivia_revision')::timestamptz);
do $$
declare
  draft jsonb := jsonb_build_object(
    'import_key', repeat('a', 64), 'prompt', 'Draft retry test', 'explanation', '',
    'level', 1, 'status', 'draft', 'options', '[]'::jsonb
  );
  first_id uuid;
  retry_id uuid;
begin
  select id into strict first_id from public.save_trivia(draft);
  select id into strict retry_id from public.save_trivia(draft);
  assert first_id = retry_id;
  assert (select count(*) = 1 from public.trivia_questions where import_key = repeat('a', 64));
end;
$$;

delete from public.experiments e where e.id = '4a91426a-6984-4782-8069-d67b34b315c3';
rollback;
