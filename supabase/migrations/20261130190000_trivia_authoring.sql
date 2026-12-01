create table public.trivia_questions (
  id uuid primary key default gen_random_uuid(),
  import_key text unique check (import_key ~ '^[a-f0-9]{64}$'),
  experiment_id uuid references public.experiments (id),
  prompt text not null check (char_length(prompt) <= 250),
  explanation text not null check (char_length(explanation) <= 1000),
  level smallint not null check (level between 1 and 3),
  status text not null check (status in ('draft', 'published')),
  published_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  translations jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((status = 'published') = (published_at is not null))
);

create table public.trivia_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.trivia_questions (id) on delete cascade,
  order_index smallint not null check (order_index between 0 and 7),
  label text not null check (char_length(label) <= 120),
  is_correct boolean not null,
  translations jsonb not null default '{}'::jsonb,
  unique (question_id, order_index)
);

create index trivia_questions_experiment_updated_idx
  on public.trivia_questions (experiment_id, updated_at desc, id);
create unique index trivia_options_correct_idx
  on public.trivia_options (question_id) where is_correct;

-- In P1 the bank and answer keys remain available to authors only. Both
-- published and draft questions use the same policy.
alter table public.trivia_questions enable row level security;
alter table public.trivia_options enable row level security;

revoke all on table public.trivia_questions, public.trivia_options from public, anon, authenticated;
grant select on table public.trivia_questions, public.trivia_options to authenticated;

create policy "trivia questions: admin read"
  on public.trivia_questions for select to authenticated
  using (public.is_admin());

create policy "trivia options: admin read"
  on public.trivia_options for select to authenticated
  using (public.is_admin());

-- Keep writes behind the two admin-checked functions so no public API path can
-- bypass question/option validation or revision checks with direct DML.
create function public.save_trivia(payload jsonb)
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
      (import_key, experiment_id, prompt, explanation, level, status, published_at, updated_by, translations)
    values
      (incoming.import_key, incoming.experiment_id, incoming.prompt, incoming.explanation, incoming.level, incoming.status,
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
        prompt = incoming.prompt, explanation = incoming.explanation, level = incoming.level,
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

create function public.delete_trivia(question_id uuid, expected_updated_at timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise insufficient_privilege;
  end if;

  delete from public.trivia_questions q
  where q.id = delete_trivia.question_id and q.updated_at = expected_updated_at;
  if not found then
    raise sqlstate 'PT409' using message = 'Question changed since it was loaded';
  end if;

  return true;
end;
$$;

revoke all on function public.save_trivia(jsonb), public.delete_trivia(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.save_trivia(jsonb), public.delete_trivia(uuid, timestamptz) to authenticated;
