-- Save rewards in the same revision-checked transaction as the question.
create or replace function public.save_trivia(payload jsonb)
returns table (id uuid, updated_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  incoming public.trivia_questions;
  previous public.trivia_questions;
  question_key uuid;
  revision timestamptz;
  answers jsonb;
begin
  if not public.is_admin() then
    raise insufficient_privilege;
  end if;

  incoming := jsonb_populate_record(null::public.trivia_questions, payload);
  answers := payload -> 'options';
  if incoming.experiment_id is not null then
    incoming.field_slug := null;
  end if;

  if jsonb_typeof(answers) is distinct from 'array' then
    raise check_violation using message = 'Options must be an array';
  end if;

  if jsonb_array_length(answers) > 8 then
    raise check_violation using message = 'Too many options';
  end if;

  if incoming.status = 'published' and (
    incoming.prompt is null or incoming.prompt !~ '[^[:space:]]'
    or incoming.explanation is null or incoming.explanation !~ '[^[:space:]]'
    or jsonb_array_length(answers) < 2
    or exists (select 1 from jsonb_array_elements(answers) as answer
      where answer->>'label' is null or answer->>'label' !~ '[^[:space:]]')
    or (select count(distinct lower(regexp_replace(answer->>'label', '^[[:space:]]+|[[:space:]]+$', '', 'g')))
      from jsonb_array_elements(answers) as answer) <> jsonb_array_length(answers)
    or (select count(*) from jsonb_array_elements(answers) as answer
      where answer->'is_correct' = 'true'::jsonb) <> 1
  ) then
    raise check_violation using message = 'Incomplete or invalid published question';
  end if;

  if exists (select 1 from jsonb_array_elements(answers) as answer
    where jsonb_typeof(answer->'is_correct') is distinct from 'boolean')
  then
    raise check_violation using message = 'Correct option must be a boolean';
  end if;

  if incoming.import_key is not null and (incoming.id is not null or incoming.status is distinct from 'draft') then
    raise check_violation using message = 'Only new drafts can use an import key';
  end if;

  if incoming.id is null then
    insert into public.trivia_questions
      (import_key, experiment_id, field_slug, prompt, explanation, level, xp_reward, points_reward, status, published_at, updated_by, translations)
    values
      (incoming.import_key, incoming.experiment_id, incoming.field_slug, incoming.prompt, incoming.explanation, incoming.level, coalesce(incoming.xp_reward, 0), coalesce(incoming.points_reward, 0), incoming.status,
       case when incoming.status = 'published' then now() end, auth.uid(),
       jsonb_build_object('id', jsonb_build_object('prompt', incoming.prompt, 'explanation', incoming.explanation)))
    on conflict (import_key) do nothing
    returning trivia_questions.id, trivia_questions.updated_at into question_key, revision;

    if not found then
      return query select q.id, q.updated_at from public.trivia_questions q
      where q.import_key = incoming.import_key
        and q.experiment_id is not distinct from incoming.experiment_id;
      return;
    end if;
  else
    select * into previous from public.trivia_questions q where q.id = incoming.id for update;
    if not found or previous.updated_at is distinct from (payload->>'expected_updated_at')::timestamptz then
      raise sqlstate 'PT409' using message = 'Question changed since it was loaded';
    end if;

    update public.trivia_questions q
    set experiment_id = incoming.experiment_id,
        field_slug = case
          when incoming.experiment_id is not null then null
          when payload ? 'field_slug' then incoming.field_slug
          else previous.field_slug
        end,
        prompt = incoming.prompt, explanation = incoming.explanation, level = incoming.level,
        xp_reward = coalesce(incoming.xp_reward, previous.xp_reward),
        points_reward = coalesce(incoming.points_reward, previous.points_reward),
        status = incoming.status, updated_by = auth.uid(),
        published_at = case when incoming.status = 'published' then coalesce(previous.published_at, now()) end,
        updated_at = greatest(clock_timestamp(), previous.updated_at + interval '1 microsecond'),
        translations = jsonb_build_object('id', jsonb_build_object('prompt', incoming.prompt, 'explanation', incoming.explanation))
    where q.id = incoming.id
    returning q.id, q.updated_at into question_key, revision;

    delete from public.trivia_options o where o.question_id = question_key;
  end if;

  insert into public.trivia_options (question_id, order_index, label, is_correct, translations)
  select question_key, seq - 1, answer->>'label', (answer->>'is_correct')::boolean,
         jsonb_build_object('id', jsonb_build_object('label', answer->>'label'))
  from jsonb_array_elements(answers) with ordinality as rows(answer, seq);

  return query select question_key, revision;
end;
$$;
