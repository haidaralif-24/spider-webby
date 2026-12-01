-- Keep the authoring tables private. Expose only the general pool and grade
-- each selected option against the current published question.
create function public.list_general_trivia()
returns table (id uuid, prompt text, options jsonb)
language sql stable security definer set search_path = ''
as $$
  select q.id, q.prompt, answers.options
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

create function public.check_general_trivia(question_id uuid, option_id uuid)
returns table (correct boolean, explanation text)
language sql stable security definer set search_path = ''
as $$
  select o.is_correct, q.explanation
  from public.trivia_questions q
  join public.trivia_options o on o.question_id = q.id
  where q.id = question_id and o.id = option_id
    and q.status = 'published' and q.experiment_id is null;
$$;

revoke all on function public.list_general_trivia(), public.check_general_trivia(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.list_general_trivia(), public.check_general_trivia(uuid, uuid)
  to anon, authenticated;

-- A starter question from each subject makes the shared pool playable after
-- deployment. The questions can be edited or unpublished through the bank.
with starter(prompt, explanation, labels, correct_position) as (
  values
    ('Kapan bayanganmu muncul?',
     'Bayangan muncul saat tubuhmu menghalangi cahaya.',
     array['Saat tubuhku menghalangi cahaya', 'Saat ruangan gelap gulita', 'Saat aku menutup mata'], 1),
    ('Apa yang terjadi saat sedikit gula diaduk dalam air?',
     'Gula larut. Artinya, gula menyebar di dalam air. Airnya jadi manis.',
     array['Gula berubah jadi pasir', 'Gula larut dalam air', 'Gula berubah jadi es'], 2),
    ('Bagian mana yang biasanya menyerap air dari tanah?',
     'Akar menyerap air dari tanah. Air itu membantu tumbuhan tumbuh.',
     array['Bunga', 'Buah', 'Akar'], 3)
), questions as (
  insert into public.trivia_questions (prompt, explanation, level, status, published_at, translations)
  select prompt, explanation, 1, 'published', now(),
    jsonb_build_object('id', jsonb_build_object('prompt', prompt, 'explanation', explanation))
  from starter
  returning id, prompt
)
insert into public.trivia_options (question_id, order_index, label, is_correct, translations)
select q.id, answer.position - 1, answer.label, answer.position = s.correct_position,
  jsonb_build_object('id', jsonb_build_object('label', answer.label))
from questions q
join starter s on s.prompt = q.prompt
cross join lateral unnest(s.labels) with ordinality as answer(label, position);
