-- Run after applying the project migrations to a disposable database.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id)
values ('11111111-1aaa-4aaa-8aaa-111111111111'), ('22222222-2aaa-4aaa-8aaa-222222222222');

insert into public.experiments (id, title, slug, field_slug, hook, difficulty, est_minutes)
values ('99999999-9aaa-4aaa-8aaa-999999999999', 'Test', 'account-test', 'fisika', 'Test', 'mudah', 1);

insert into public.trivia_questions (id, prompt, explanation, level, status, experiment_id, published_at)
values
  ('33333333-3aaa-4aaa-8aaa-333333333333', 'General', 'Feedback', 1, 'published', null, now()),
  ('44444444-4aaa-4aaa-8aaa-444444444444', 'Linked', 'Feedback', 1, 'published', '99999999-9aaa-4aaa-8aaa-999999999999', now()),
  ('55555555-5aaa-4aaa-8aaa-555555555555', 'Draft', 'Feedback', 1, 'draft', null, null),
  ('66666666-6aaa-4aaa-8aaa-666666666666', 'Another general question', 'Feedback', 1, 'published', null, now());

update public.trivia_questions set xp_reward = 125, points_reward = 3
where id = '33333333-3aaa-4aaa-8aaa-333333333333';

insert into public.trivia_options (id, question_id, order_index, label, is_correct) values
  ('77777777-7aaa-4aaa-8aaa-777777777777', '33333333-3aaa-4aaa-8aaa-333333333333', 0, 'Yes', true),
  ('88888888-8aaa-4aaa-8aaa-888888888888', '33333333-3aaa-4aaa-8aaa-333333333333', 1, 'No', false),
  ('00000000-0aaa-4aaa-8aaa-000000000000', '66666666-6aaa-4aaa-8aaa-666666666666', 0, 'Yes', true);

set local role anon;
do $$
begin
  assert not has_function_privilege(current_user, 'public.import_guest_trivia(uuid[])', 'execute');
  assert not has_function_privilege(current_user, 'public.check_player_trivia(uuid,uuid)', 'execute');
  assert not has_table_privilege(current_user, 'public.trivia_completions', 'select');
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1aaa-4aaa-8aaa-111111111111","app_metadata":{"spiderweb_player":true}}';
do $$
declare
  general_id constant uuid := '33333333-3aaa-4aaa-8aaa-333333333333';
  other_id constant uuid := '66666666-6aaa-4aaa-8aaa-666666666666';
  correct_option constant uuid := '77777777-7aaa-4aaa-8aaa-777777777777';
  wrong_option constant uuid := '88888888-8aaa-4aaa-8aaa-888888888888';
  verified timestamptz;
begin
  perform public.import_guest_trivia(array[
    general_id, general_id, '44444444-4aaa-4aaa-8aaa-444444444444'::uuid,
    '55555555-5aaa-4aaa-8aaa-555555555555'::uuid
  ]);
  assert (select count(*) from public.trivia_completions) = 1;
  assert (select verified_at is null from public.trivia_completions where question_id = general_id);
  assert (select completed_count=1 and total_xp=0 and points_balance=0 from public.player_reward_totals());
  assert not exists (select from public.check_player_trivia(other_id, correct_option));
  assert not exists (select from public.check_general_trivia(other_id, correct_option));

  assert (select not correct from public.check_player_trivia(general_id, wrong_option));
  assert (select verified_at is null from public.trivia_completions where question_id = general_id);
  assert (select correct from public.check_player_trivia(general_id, correct_option));
  select verified_at into verified from public.trivia_completions where question_id = general_id;
  assert verified is not null;
  perform public.check_player_trivia(general_id, correct_option);
  perform public.import_guest_trivia(array[general_id]);
  assert (select verified_at = verified from public.trivia_completions where question_id = general_id);
  assert (select completed_count=1 and total_xp=125 and points_balance=3 from public.player_reward_totals());
  assert not has_function_privilege(current_user, 'public.award_points(uuid,integer)', 'execute');
  assert not has_table_privilege(current_user, 'public.points_ledger', 'insert');
end;
$$;

set local request.jwt.claims = '{"sub":"22222222-2aaa-4aaa-8aaa-222222222222","app_metadata":{"spiderweb_player":true}}';
do $$
begin
  assert not exists (select from public.trivia_completions);
  assert (select completed_count=0 and total_xp=0 and points_balance=0 from public.player_reward_totals());
end;
$$;

set local request.jwt.claims = '{"sub":"22222222-2aaa-4aaa-8aaa-222222222222","app_metadata":{}}';
do $$
begin
  perform public.import_guest_trivia('{}');
  raise exception 'Non-player account imported progress';
exception when insufficient_privilege then
  null;
end;
$$;

reset role;
delete from auth.users where id = '11111111-1aaa-4aaa-8aaa-111111111111';
do $$
begin
  assert not exists (select from public.trivia_completions where user_id = '11111111-1aaa-4aaa-8aaa-111111111111');
end;
$$;

set local role service_role;
do $$
begin
  for attempt in 1..30 loop
    assert public.reserve_player_signup('fixture-network');
  end loop;
  assert not public.reserve_player_signup('fixture-network');
  assert public.reserve_player_signup('other-network');
end;
$$;

rollback;
