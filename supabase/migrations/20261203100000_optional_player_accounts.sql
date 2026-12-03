alter table public.trivia_questions
  add column xp_reward integer not null default 0 check (xp_reward between 0 and 1000000),
  add column points_reward integer not null default 0 check (points_reward between 0 and 1000000);

create table public.trivia_completions (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null,
  verified_at timestamptz,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  primary key (user_id, question_id)
);

create table public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  reason text not null,
  question_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, reason, question_id)
);

create table public.player_signup_limits (
  network_key text primary key,
  attempts integer not null,
  hour_bucket timestamptz not null
);

alter table public.player_signup_limits enable row level security;
revoke all on public.player_signup_limits from public, anon, authenticated;

create function public.reserve_player_signup(network_key text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  current_hour timestamptz := date_trunc('hour', now());
begin
  delete from public.player_signup_limits where hour_bucket < current_hour;
  insert into public.player_signup_limits as limits values (network_key, 1, current_hour)
    on conflict on constraint player_signup_limits_pkey do update
      set attempts = limits.attempts + 1 where limits.attempts < 30;
  return found;
end;
$$;

revoke all on function public.reserve_player_signup(text) from public, anon, authenticated;
grant execute on function public.reserve_player_signup(text) to service_role;

create index points_ledger_user_idx on public.points_ledger(user_id);
alter table public.trivia_completions enable row level security;
alter table public.points_ledger enable row level security;
revoke all on public.trivia_completions, public.points_ledger from public, anon, authenticated;
grant select on public.trivia_completions, public.points_ledger to authenticated;

create policy "players read their own completions" on public.trivia_completions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "players read their own points" on public.points_ledger
  for select to authenticated using (user_id = (select auth.uid()));

-- A deleted question keeps its completion history, but is excluded from current set counts.
create function public.import_guest_trivia(question_ids uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
begin
  if player_id is null or auth.jwt()->'app_metadata'->>'spiderweb_player' is distinct from 'true' then
    raise insufficient_privilege;
  end if;
  if coalesce(cardinality(question_ids), 0) > 1000 then
    raise check_violation using message = 'Too many question IDs';
  end if;

  insert into public.trivia_completions (user_id, question_id)
  select player_id, q.id from public.trivia_questions q
  where q.id = any(question_ids) and q.status = 'published' and q.experiment_id is null
  on conflict do nothing;
end;
$$;

create or replace function public.check_general_trivia(question_id uuid, option_id uuid)
returns table (correct boolean, explanation text)
language sql stable security definer set search_path = ''
as $$
  select o.is_correct, q.explanation
  from public.trivia_questions q
  join public.trivia_options o on o.question_id = q.id
  where q.id = $1 and o.id = $2
    and q.status = 'published' and q.experiment_id is null;
$$;

create function public.award_points(question_id uuid, amount integer)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.points_ledger (user_id, amount, reason, question_id)
  select auth.uid(), $2, 'trivia', $1 where $2 > 0
  on conflict (user_id, reason, question_id) do nothing;
$$;

revoke all on function public.award_points(uuid, integer) from public, anon, authenticated;

create function public.check_player_trivia(question_id uuid, option_id uuid)
returns table (correct boolean, explanation text)
language plpgsql security definer set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
  question_xp integer;
  question_points integer;
begin
  if player_id is null or auth.jwt()->'app_metadata'->>'spiderweb_player' is distinct from 'true' then
    raise insufficient_privilege;
  end if;

  select o.is_correct, q.explanation, q.xp_reward, q.points_reward
    into correct, explanation, question_xp, question_points
  from public.trivia_questions q
  join public.trivia_options o on o.question_id = q.id
  where q.id = $1 and o.id = $2 and q.status = 'published' and q.experiment_id is null;
  if not found then return; end if;

  if correct then
    insert into public.trivia_completions (user_id, question_id, verified_at, xp_awarded)
    values (player_id, question_id, now(), question_xp)
    on conflict on constraint trivia_completions_pkey do update
      set verified_at = excluded.verified_at, xp_awarded = excluded.xp_awarded
      where public.trivia_completions.verified_at is null;
    if found then
      perform public.award_points(question_id, question_points);
    end if;
  end if;
  return next;
end;
$$;

create function public.player_reward_totals()
returns table (completed_count bigint, total_xp bigint, points_balance bigint)
language sql stable set search_path = ''
as $$
  select count(*), coalesce(sum(xp_awarded), 0),
    (select coalesce(sum(amount), 0) from public.points_ledger where user_id = auth.uid())
  from public.trivia_completions where user_id = auth.uid();
$$;

revoke all on function public.import_guest_trivia(uuid[]), public.check_player_trivia(uuid, uuid),
  public.player_reward_totals() from public, anon, authenticated;
grant execute on function public.import_guest_trivia(uuid[]), public.check_player_trivia(uuid, uuid),
  public.player_reward_totals() to authenticated;
