-- Run against a disposable database after the migrations.
\set ON_ERROR_STOP on
begin;
insert into public.trivia_questions (id,prompt,explanation,level,status)
values ('17000000-0000-4000-8000-000000000001','Pilih satu','Satu',1,'draft');
insert into public.trivia_options (question_id,order_index,label,is_correct)
values ('17000000-0000-4000-8000-000000000001',0,'Satu',true),
       ('17000000-0000-4000-8000-000000000001',1,'Dua',false);
set local role authenticated;
set local request.jwt.claims='{"app_metadata":{"role":"admin"}}';
do $$
declare
  k constant uuid := '17000000-0000-4000-8000-000000000001';
  s jsonb := public.read_translation('trivia',k);
  en jsonb := '{"prompt":"Choose one","explanation":"One","options.0.label":"One","options.1.label":"Two"}';
begin
  assert not (s->'fields' ? 'is_correct');
  perform public.write_translation('trivia',k,s->>'hash',0,en,'test-model',false);
  begin
    perform public.write_translation('trivia',k,s->>'hash',0,en,'test-model',false);
    raise exception 'Accepted a late generation';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform public.write_translation('trivia',k,s->>'hash',1,en - 'prompt',null,true);
    raise exception 'Accepted incomplete fields';
  exception when check_violation then null; end;
  begin
    perform public.write_translation('trivia',k,s->>'hash',1,en || '{"options.1.label":"ONE"}',null,true);
    raise exception 'Accepted duplicate choices';
  exception when check_violation then null; end;
  s := public.write_translation('trivia',k,s->>'hash',1,en,null,true);
  assert (s#>>'{draft,approved}')::boolean;
end;
$$;
reset role;
update public.trivia_questions set xp_reward=2 where id='17000000-0000-4000-8000-000000000001';
do $$
declare s jsonb := public.read_translation('trivia','17000000-0000-4000-8000-000000000001');
begin assert s->>'hash' = s#>>'{draft,hash}'; end;
$$;
update public.trivia_options set is_correct=false where question_id='17000000-0000-4000-8000-000000000001';
update public.trivia_options set is_correct=true where question_id='17000000-0000-4000-8000-000000000001' and order_index=1;
do $$
declare s jsonb := public.read_translation('trivia','17000000-0000-4000-8000-000000000001');
begin
  assert s->>'hash' <> s#>>'{draft,hash}';
  begin
    perform public.write_translation('trivia','17000000-0000-4000-8000-000000000001',
      s#>>'{draft,hash}',2,s#>'{draft,english}',null,true);
    raise exception 'Approved a stale translation';
  exception when sqlstate 'PT409' then null; end;
end;
$$;
-- Child IDs change during an Indonesian autosave even with identical content.
do $$
declare
  k uuid := gen_random_uuid();
  asset uuid := gen_random_uuid();
  s jsonb;
begin
  insert into public.experiments(id,slug,field_slug,title,hook,difficulty,est_minutes)
    values(k,'translation-test','fisika','Kertas','Lipat kertas','mudah',1);
  insert into public.experiment_steps(experiment_id,order_index,title,body)
    values(k,0,'Lipat','Lipat sekali.');
  s := public.read_translation('experiment',k);
  assert s#>>'{fields,steps.0.body}' = 'Lipat sekali.';
  assert not ((s->'fields') ? 'steps.0.flow_label');
  perform public.write_translation('experiment',k,s->>'hash',0,
    '{"title":"Paper","hook":"Fold paper","steps.0.title":"Fold","steps.0.body":"Fold once."}','model',false);
  delete from public.experiment_steps where experiment_id=k;
  insert into public.experiment_steps(experiment_id,order_index,title,body)
    values(k,0,'Lipat','Lipat sekali.');
  s := public.read_translation('experiment',k);
  assert s->>'hash'=s#>>'{draft,hash}';
  update public.experiment_steps set body='Lipat dua kali.' where experiment_id=k;
  s := public.read_translation('experiment',k);
  assert s->>'hash'<>s#>>'{draft,hash}';
  insert into public.media(id,public_id,alt,width,height,format,bytes)
    values(asset,'translation-test','Kertas putih',20,20,'png',16);
  s := public.read_translation('media',asset);
  assert s->'fields' = '{"alt":"Kertas putih"}'::jsonb;
  perform public.write_translation('media',asset,s->>'hash',0,'{"alt":"White paper"}','model',false);
  delete from public.media where id=asset;
  assert not exists(select from public.english_translations where media_id=asset);
end;
$$;
set local role authenticated;
set local request.jwt.claims='{}';
do $$
begin
  assert not exists (select from public.english_translations);
  begin
    perform public.read_translation('trivia','17000000-0000-4000-8000-000000000001');
    raise exception 'Non-admin read a translation';
  exception when insufficient_privilege then null; end;
  assert not has_function_privilege('anon','public.read_translation(text,uuid)','execute');
end;
$$;
rollback;
