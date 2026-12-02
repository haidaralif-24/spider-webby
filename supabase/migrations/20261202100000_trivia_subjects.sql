alter table public.trivia_questions
  add column field_slug text check (field_slug in ('fisika', 'kimia', 'biologi'));

-- Match the three original starter questions so a fresh seed can extend them.
update public.trivia_questions q set
  field_slug = starter.field_slug,
  import_key = coalesce(q.import_key, encode(sha256(convert_to(starter.seed_key, 'UTF8')), 'hex'))
from (values
  ('fisika', 'Kapan bayanganmu muncul?', 'starter-fisika-bayangan'),
  ('kimia', 'Apa yang terjadi saat sedikit gula diaduk dalam air?', 'starter-kimia-gula'),
  ('biologi', 'Bagian mana yang biasanya menyerap air dari tanah?', 'starter-biologi-akar')
) starter(field_slug, prompt, seed_key)
where q.prompt = starter.prompt and q.experiment_id is null and q.updated_by is null;

drop function public.list_general_trivia();

create function public.list_general_trivia()
returns table (id uuid, prompt text, options jsonb, field_slug text)
language sql stable security definer set search_path = ''
as $$
  select q.id, q.prompt, answers.options, q.field_slug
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
