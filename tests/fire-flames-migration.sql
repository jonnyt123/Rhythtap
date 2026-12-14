\set ON_ERROR_STOP on
-- Disposable DB only. No production credentials or data.
create role anon; create role authenticated; create role service_role;
create table player_profiles(user_id uuid primary key, xp bigint not null default 0,level integer default 1,songs_completed integer default 0,perfect_hits bigint default 0,best_combo integer default 0,coins bigint default 0);
create table player_progress_events(id bigint generated always as identity primary key,user_id uuid references player_profiles, song_id text,difficulty text,score bigint,accuracy numeric,max_combo int,perfect_hits int,xp_awarded int,daily_bonus int default 0,created_at timestamptz default now(),source_match_id uuid,source_run_id uuid,coin_awarded int default 0,coin_base_awarded int default 0,coin_bonus_awarded int default 0,first_clear_bonus int default 0,s_rank_bonus int default 0,full_combo_bonus int default 0,miss_hits int default 0,bonus_eligible boolean default false);
create unique index player_progress_events_user_run_uidx on player_progress_events(user_id,source_run_id) where source_run_id is not null;
create table player_song_scores(user_id uuid references player_profiles,song_id text,difficulty text,chart_version smallint default 4 check(chart_version in(3,4,5)),high_score bigint,best_accuracy numeric,best_combo int,plays int,updated_at timestamptz default now(),primary key(user_id,song_id,difficulty,chart_version));
create table multiplayer_matches(match_id uuid primary key,song_id text,chart_version int default 3 check(chart_version in(3,4,5)));
create table multiplayer_results(match_id uuid,player_id uuid,song_id text,difficulty text,validation_version int,score bigint,accuracy numeric,max_combo int,perfect_count int,primary key(match_id,player_id));
create table song_store_catalog(song_id text primary key);
create table player_song_coin_milestones(user_id uuid references player_profiles,song_id text references song_store_catalog,difficulty text,milestone text,coin_awarded int,primary key(user_id,song_id,difficulty,milestone));
create or replace function public.apply_progress_coin_award()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base_award integer := 0;
  bonus_award integer := 0;
  milestone_award integer;
begin
  new.coin_base_awarded := 0;
  new.coin_bonus_awarded := 0;
  new.first_clear_bonus := 0;
  new.s_rank_bonus := 0;
  new.full_combo_bonus := 0;

  if new.xp_awarded <= 0 then
    new.coin_awarded := 0;
    return new;
  end if;

  base_award := least(100, greatest(25, round(new.xp_awarded::numeric / 15)::integer));
  new.coin_base_awarded := base_award;

  if new.bonus_eligible then
    milestone_award := null;
    insert into public.player_song_coin_milestones(user_id,song_id,difficulty,milestone,coin_awarded)
    values(new.user_id,new.song_id,'ANY','first-clear',15)
    on conflict do nothing
    returning coin_awarded into milestone_award;
    if milestone_award is not null then
      new.first_clear_bonus := milestone_award;
      bonus_award := bonus_award + milestone_award;
    end if;

    if new.accuracy >= 95 then
      milestone_award := null;
      insert into public.player_song_coin_milestones(user_id,song_id,difficulty,milestone,coin_awarded)
      values(new.user_id,new.song_id,new.difficulty,'s-rank',10)
      on conflict do nothing
      returning coin_awarded into milestone_award;
      if milestone_award is not null then
        new.s_rank_bonus := milestone_award;
        bonus_award := bonus_award + milestone_award;
      end if;
    end if;

    if new.miss_hits = 0 and new.max_combo > 0 then
      milestone_award := null;
      insert into public.player_song_coin_milestones(user_id,song_id,difficulty,milestone,coin_awarded)
      values(new.user_id,new.song_id,new.difficulty,'full-combo',15)
      on conflict do nothing
      returning coin_awarded into milestone_award;
      if milestone_award is not null then
        new.full_combo_bonus := milestone_award;
        bonus_award := bonus_award + milestone_award;
      end if;
    end if;
  end if;

  new.coin_bonus_awarded := bonus_award;
  new.coin_awarded := base_award + bonus_award;

  update public.player_profiles
  set coins = coins + new.coin_awarded
  where user_id = new.user_id;

  if not found then
    raise exception 'Player profile not found';
  end if;

  return new;
end;
$$;

revoke all on function public.apply_progress_coin_award() from public, anon, authenticated;


create trigger player_progress_events_award_coins before insert on player_progress_events for each row execute function apply_progress_coin_award();
insert into song_store_catalog values('through-fire-flames'),('crazy-train');
insert into player_profiles(user_id,coins) select ('00000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,449 from generate_series(1,8) i;
insert into player_song_scores(user_id,song_id,difficulty,chart_version,high_score,best_accuracy,best_combo,plays) values('00000000-0000-0000-0000-000000000001','through-fire-flames','NORMAL',4,999999,99,99,8);
create table score_before as select * from player_song_scores;
\ir ../supabase/migrations/20261212121000_fire_flames_chart_v6.sql
do $$
declare u uuid; d text; i int:=0; r uuid; before_coins bigint; before_xp bigint; match_key uuid;
begin
 if exists(select * from score_before except select * from player_song_scores) then raise exception 'legacy row changed'; end if;
 foreach d in array array['EASY','NORMAL','HARD'] loop
 i:=i+1;u:=('00000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid;r:=gen_random_uuid();
 perform * from record_validated_player_game_v2(u,'through-fire-flames',d,12000,100,12,12,6,r,0);
 select coins,xp into before_coins,before_xp from player_profiles where user_id=u;
 perform * from record_validated_player_game_v2(u,'through-fire-flames',d,12000,100,12,12,6,r,0);
 if not exists(select 1 from player_song_scores where user_id=u and song_id='through-fire-flames' and difficulty=d and chart_version=6 and plays=1) then raise exception 'V6 score missing'; end if;
 if not exists(select 1 from player_profiles where user_id=u and coins=before_coins and xp=before_xp and coins>449 and songs_completed=1) then raise exception 'retry modified awards'; end if;
 if (select count(*) from player_progress_events where user_id=u)<>1 then raise exception 'duplicate progress';end if;
 end loop;
 if exists(select * from score_before except select * from player_song_scores) then raise exception 'legacy row overwritten'; end if;
 u:='00000000-0000-0000-0000-000000000004';
 perform * from record_validated_player_game_v2(u,'crazy-train','NORMAL',1000,100,1,1,5,gen_random_uuid(),0);
 if not exists(select 1 from player_song_scores where user_id=u and chart_version=4) then raise exception 'V5 normal version changed';end if;
 begin
 perform * from record_validated_player_game_v2(u,'crazy-train','HARD',1000,100,1,1,6,gen_random_uuid(),0);
 raise exception 'V6 accepted unrelated song';
 exception when others then if sqlerrm<>'Invalid chart version' then raise;end if;
 end;
 u:='00000000-0000-0000-0000-000000000005';match_key:=gen_random_uuid();
 insert into multiplayer_matches(match_id,song_id,chart_version) values(match_key,'through-fire-flames',6);
 insert into multiplayer_results values(match_key,u,'through-fire-flames','NORMAL',6,1000,100,1,1);
 perform * from record_validated_multiplayer_progress(u,match_key);
 select coins,xp into before_coins,before_xp from player_profiles where user_id=u;
 perform * from record_validated_multiplayer_progress(u,match_key);
 if not exists(select 1 from player_song_scores where user_id=u and chart_version=6 and plays=1) then raise exception 'V6 battle score missing';end if;
 if not exists(select 1 from player_profiles where user_id=u and coins=before_coins and xp=before_xp and songs_completed=1) then raise exception 'duplicate battle award';end if;
 begin insert into multiplayer_matches values(gen_random_uuid(),'crazy-train',6);raise exception 'unrelated match accepted';exception when check_violation then null;end;
 if has_function_privilege('anon','record_validated_player_game_v2(uuid,text,text,bigint,numeric,integer,integer,integer,uuid,integer)','execute') or has_function_privilege('authenticated','record_validated_multiplayer_progress(uuid,uuid)','execute') then raise exception 'RPC exposed';end if;
 if not has_function_privilege('service_role','record_validated_multiplayer_progress(uuid,uuid)','execute') then raise exception 'service grant missing';end if;
 raise notice 'V6_SQL_PASS legacy rows preserved; 3 solo difficulties; idempotency; coin awards; V5 compatibility; V6 battle; constraints and grants';
end $$;
