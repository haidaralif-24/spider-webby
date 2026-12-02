-- Keep the levels of questions that an admin has already edited.
update public.trivia_questions q set
  level = starter.level,
  updated_at = greatest(clock_timestamp(), q.updated_at + interval '1 microsecond')
from (values
  ('starter-fisika-magnet', 2),
  ('starter-fisika-bunyi', 3),
  ('starter-kimia-minyak', 2),
  ('starter-kimia-garam', 3),
  ('starter-biologi-kupu-kupu', 2),
  ('starter-biologi-cahaya', 3)
) starter(seed_key, level)
where q.import_key = encode(sha256(convert_to(starter.seed_key, 'UTF8')), 'hex')
  and q.level = 1 and q.updated_by is null;

drop function public.list_general_trivia();

create function public.list_general_trivia()
returns table (id uuid, prompt text, options jsonb, field_slug text, level smallint)
language sql stable security definer set search_path = ''
as $$
  select q.id, q.prompt, answers.options, q.field_slug, q.level
  from public.trivia_questions q
  cross join lateral (
    select jsonb_agg(
      jsonb_build_object('id', o.id, 'label', o.label) order by o.order_index
    ) as options
    from public.trivia_options o
    where o.question_id = q.id
  ) answers
  where q.status = 'published' and q.experiment_id is null
  order by q.published_at, q.id;
$$;

revoke all on function public.list_general_trivia() from public, anon, authenticated;
grant execute on function public.list_general_trivia() to anon, authenticated;
