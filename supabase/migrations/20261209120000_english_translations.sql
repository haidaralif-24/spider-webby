-- Reviewed English belongs to the stable parent. The Indonesian editors replace child IDs.
create table public.english_translations (
  experiment_id uuid references public.experiments(id) on delete cascade,
  question_id uuid references public.trivia_questions(id) on delete cascade,
  media_id uuid references public.media(id) on delete cascade,
  check (num_nonnulls(experiment_id, question_id, media_id) = 1),
  kind text generated always as (case when experiment_id is not null then 'experiment'
    when question_id is not null then 'trivia' else 'media' end) stored,
  source_id uuid generated always as (coalesce(experiment_id, question_id, media_id)) stored,
  primary key (kind, source_id),
  source_hash text not null,
  source_fields jsonb not null,
  english jsonb not null,
  model text not null,
  approved boolean not null default false,
  revision integer not null default 1,
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.english_translations enable row level security;
revoke all on public.english_translations from public, anon, authenticated;
grant select on public.english_translations to authenticated;
create policy "admins read English drafts" on public.english_translations
  for select to authenticated using (public.is_admin());

create function public.read_translation(p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fields jsonb;
  answer_key integer;
  draft public.english_translations;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if p_kind = 'experiment' then
    select jsonb_build_object('title', e.title, 'hook', e.hook) into strict fields
      from public.experiments e where id = p_id for share;
    select fields || coalesce(jsonb_object_agg(section || '.' || pos || '.' || f.key, f.value), '{}')
    into fields from (
      select 'materials' as section, order_index as pos, jsonb_build_object('label',label) as item
        from public.experiment_materials where experiment_id=p_id
      union all select 'steps', order_index, jsonb_build_object('title',title,'body',body,'flow_label',flow_label)
        from public.experiment_steps where experiment_id=p_id
      union all select 'concepts', order_index, jsonb_build_object('title',title,'body',body)
        from public.experiment_concepts where experiment_id=p_id
      union all select 'hazards', order_index, jsonb_build_object('hazard',hazard,'prevention',prevention,'response',response)
        from public.experiment_hazards where experiment_id=p_id
    ) sections cross join lateral jsonb_each_text(item) f;
  elsif p_kind = 'trivia' then
    select jsonb_build_object('prompt',prompt,'explanation',explanation) into strict fields
      from public.trivia_questions where id=p_id for share;
    select fields || coalesce(jsonb_object_agg('options.' || order_index || '.label',label),'{}'),
      max(order_index) filter (where is_correct) into fields, answer_key
      from public.trivia_options where question_id=p_id;
  elsif p_kind = 'media' then
    select jsonb_build_object('alt',alt) into strict fields from public.media where id=p_id for share;
  else
    raise invalid_parameter_value;
  end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into fields from jsonb_each_text(fields)
    where btrim(value) <> '';
  select * into draft from public.english_translations where kind=p_kind and source_id=p_id;
  return jsonb_build_object('fields',fields,'hash',md5(jsonb_build_array(fields,answer_key)::text),
    'draft',case when draft.revision is not null then jsonb_build_object('english',draft.english,
      'source',draft.source_fields,'hash',draft.source_hash,'revision',draft.revision,
      'approved',draft.approved,'model',draft.model) end);
end;
$$;

create function public.write_translation(p_kind text, p_id uuid, p_hash text, p_revision integer,
  p_english jsonb, p_model text, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb;
  fields jsonb;
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  -- Serialize translation writers, including first drafts. read_translation then
  -- locks the Indonesian parent against its editor until this transaction commits.
  perform pg_advisory_xact_lock(hashtextextended(p_kind || p_id::text,0));
  snapshot := public.read_translation(p_kind,p_id);
  fields := snapshot->'fields';
  if snapshot->>'hash' is distinct from p_hash or
     coalesce((snapshot#>>'{draft,revision}')::integer,0) is distinct from p_revision then
    raise sqlstate 'PT409' using message='Translation changed';
  end if;
  if p_english is null or jsonb_typeof(p_english) <> 'object' or fields = '{}' or
     exists(select 1 from jsonb_object_keys(fields) k where not p_english ? k) or
     exists(select 1 from jsonb_each(p_english) f where not fields ? f.key
       or jsonb_typeof(f.value) <> 'string' or btrim(f.value #>> '{}') = '') or
     exists(select 1 from jsonb_each_text(p_english) f where f.key like 'options.%'
       group by lower(btrim(f.value)) having count(*) > 1) then
    raise check_violation using message='Invalid English fields';
  end if;
  if p_model is null and (snapshot#>>'{draft,hash}' is distinct from p_hash) then
    raise sqlstate 'PT409' using message='Regenerate from current source';
  end if;
  insert into public.english_translations as t
    (experiment_id,question_id,media_id,source_hash,source_fields,english,model,approved,updated_by)
    values (case when p_kind='experiment' then p_id end,case when p_kind='trivia' then p_id end,
      case when p_kind='media' then p_id end,p_hash,fields,p_english,
      coalesce(p_model,snapshot#>>'{draft,model}'),p_approve,auth.uid())
    on conflict (kind,source_id) do update set source_hash=excluded.source_hash,
      source_fields=excluded.source_fields, english=excluded.english,model=excluded.model,
      approved=excluded.approved,revision=t.revision+1,updated_by=excluded.updated_by;
  return public.read_translation(p_kind,p_id);
end;
$$;
revoke all on function public.read_translation(text,uuid),
  public.write_translation(text,uuid,text,integer,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.read_translation(text,uuid),
  public.write_translation(text,uuid,text,integer,jsonb,text,boolean) to authenticated;
