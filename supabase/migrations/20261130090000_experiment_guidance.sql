create table public.experiment_hazards (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments(id) on delete cascade,
  order_index integer not null,
  hazard text not null,
  prevention text not null,
  response text not null,
  translations jsonb not null default '{}'::jsonb,
  unique (experiment_id, order_index)
);

alter table public.experiment_hazards enable row level security;
create policy "hazards: admin full access"
  on public.experiment_hazards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "hazards: published experiment"
  on public.experiment_hazards for select to anon, authenticated
  using (exists (
    select 1 from public.experiments e
    where e.id = experiment_id and e.status = 'published'
  ));
grant select on public.experiment_hazards to anon;
grant select, insert, update, delete on public.experiment_hazards to authenticated;

alter table public.experiment_concepts
  add column media_id uuid references public.media(id) on delete set null;
create index experiment_concepts_media_idx on public.experiment_concepts(media_id)
  where media_id is not null;
create policy "media: published concept illustration"
  on public.media for select to anon, authenticated
  using (exists (
    select 1 from public.experiment_concepts c
    join public.experiments e on e.id = c.experiment_id
    where c.media_id = media.id and e.status = 'published'
  ));

-- The parent lock serializes complete edits, including child replacement.
-- Return the former public route so a rename, field move, or unpublish expires it.
create function public.save_experiment(payload jsonb)
returns table (id uuid, old_slug text, old_field text, updated_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
declare
  incoming public.experiments := jsonb_populate_record(null::public.experiments, payload);
  previous public.experiments;
  experiment_key uuid;
begin
  if not public.is_admin() then
    raise insufficient_privilege;
  end if;

  if incoming.status = 'published' and exists (
    select 1 from jsonb_array_elements(payload->'hazards') as h
    where coalesce(btrim(h->>'hazard'), '') = ''
       or coalesce(btrim(h->>'prevention'), '') = ''
       or coalesce(btrim(h->>'response'), '') = ''
  ) then
    raise check_violation using message = 'Incomplete published hazard';
  end if;

  if incoming.id is null then
    insert into public.experiments
      (slug, field_slug, title, author_name, hook, difficulty, est_minutes,
       hero_media_id, status, published_at, updated_by)
    values
      (incoming.slug, incoming.field_slug, incoming.title, incoming.author_name,
       incoming.hook, incoming.difficulty, incoming.est_minutes, incoming.hero_media_id,
       incoming.status, case when incoming.status = 'published' then now() end, auth.uid())
    returning experiments.id into experiment_key;
  else
    select * into strict previous from public.experiments e where e.id = incoming.id for update;
    if previous.updated_at is distinct from (payload->>'expected_updated_at')::timestamptz then
      raise sqlstate 'PT409' using message = 'Experiment changed since it was loaded';
    end if;
    experiment_key := previous.id;
    update public.experiments e set
      slug = incoming.slug, field_slug = incoming.field_slug, title = incoming.title,
      author_name = incoming.author_name, hook = incoming.hook, difficulty = incoming.difficulty,
      est_minutes = incoming.est_minutes, hero_media_id = incoming.hero_media_id,
      status = incoming.status, updated_by = auth.uid(),
      published_at = case when incoming.status = 'published' then coalesce(previous.published_at, now()) end
    where e.id = experiment_key;
    delete from public.experiment_materials where experiment_id = experiment_key;
    delete from public.experiment_steps where experiment_id = experiment_key;
    delete from public.experiment_concepts where experiment_id = experiment_key;
    delete from public.experiment_hazards where experiment_id = experiment_key;
  end if;

  insert into public.experiment_materials (experiment_id, order_index, label)
    select experiment_key, seq - 1, item->>'label'
    from jsonb_array_elements(payload->'materials') with ordinality as rows(item,seq);

  insert into public.experiment_steps (experiment_id, order_index, title, flow_label, body, media_id)
    select experiment_key, seq - 1, item->>'title', item->>'flow_label', item->>'body', (item->>'media_id')::uuid
    from jsonb_array_elements(payload->'steps') with ordinality as rows(item,seq);

  insert into public.experiment_concepts (experiment_id, order_index, title, body, media_id)
    select experiment_key, seq - 1, item->>'title', item->>'body', (item->>'media_id')::uuid
    from jsonb_array_elements(payload->'concepts') with ordinality as rows(item,seq);

  insert into public.experiment_hazards (experiment_id, order_index, hazard, prevention, response, translations)
    select experiment_key, seq - 1, item->>'hazard', item->>'prevention', item->>'response',
      jsonb_build_object('id', jsonb_build_object('hazard', item->>'hazard', 'prevention', item->>'prevention', 'response', item->>'response'))
    from jsonb_array_elements(payload->'hazards') with ordinality as rows(item,seq);

  update public.media m set status = 'in_use'
    where m.status <> 'in_use' and (
      m.id = incoming.hero_media_id
      or m.id in (select s.media_id from public.experiment_steps s where s.experiment_id = experiment_key)
      or m.id in (select c.media_id from public.experiment_concepts c where c.experiment_id = experiment_key)
    );

  return query select experiment_key,
    case when previous.status = 'published' then previous.slug end,
    case when previous.status = 'published' then previous.field_slug end,
    (select e.updated_at from public.experiments e where e.id = experiment_key);
end;
$$;

revoke all on function public.save_experiment(jsonb) from public, anon;
grant execute on function public.save_experiment(jsonb) to authenticated;
