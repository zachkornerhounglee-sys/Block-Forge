-- Blockforge schema. Run once in Supabase: SQL Editor -> paste -> Run.
create table profiles(
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  bio text default '' check (char_length(bio) <= 300),
  created_at timestamptz default now());
create table games(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  description text default '' check (char_length(description) <= 500),
  category text default 'other',
  published boolean default false,
  plays int default 0, likes int default 0,
  data jsonb not null check (pg_column_size(data) < 2000000),
  created_at timestamptz default now(), updated_at timestamptz default now());
create table game_versions(
  id bigserial primary key, game_id uuid not null references games on delete cascade,
  data jsonb not null, created_at timestamptz default now());
create table likes(user_id uuid references profiles on delete cascade, game_id uuid references games on delete cascade, primary key(user_id, game_id));
create table follows(follower uuid references profiles on delete cascade, followed uuid references profiles on delete cascade, primary key(follower, followed), check (follower <> followed));
create table comments(id bigserial primary key, game_id uuid references games on delete cascade, user_id uuid references profiles on delete cascade, body text not null check (char_length(body) between 1 and 300), created_at timestamptz default now());
create table reports(id bigserial primary key, reporter uuid references profiles, target_type text not null, target_id text not null, reason text not null check (char_length(reason) <= 500), created_at timestamptz default now());

create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id, username) values (new.id, coalesce(new.raw_user_meta_data->>'username', 'user'||substr(new.id::text,1,8))); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function handle_new_user();

create function snapshot_version() returns trigger language plpgsql as $$
begin if new.data is distinct from old.data then insert into game_versions(game_id,data) values (old.id, old.data); end if; new.updated_at=now(); return new; end $$;
create trigger games_version before update on games for each row execute function snapshot_version();

create function bump_likes() returns trigger language plpgsql security definer set search_path=public as $$
begin if tg_op='INSERT' then update games set likes=likes+1 where id=new.game_id; else update games set likes=greatest(likes-1,0) where id=old.game_id; end if; return null; end $$;
create trigger likes_count after insert or delete on likes for each row execute function bump_likes();

create function inc_plays(gid uuid) returns void language sql security definer set search_path=public as
$$ update games set plays=plays+1 where id=gid and published $$;

alter table profiles enable row level security; alter table games enable row level security; alter table game_versions enable row level security;
alter table likes enable row level security; alter table follows enable row level security; alter table comments enable row level security; alter table reports enable row level security;
create policy "profiles read" on profiles for select using (true);
create policy "profiles self update" on profiles for update using (auth.uid()=id);
create policy "games read published or own" on games for select using (published or owner=auth.uid());
create policy "games insert own" on games for insert with check (owner=auth.uid());
create policy "games update own" on games for update using (owner=auth.uid()) with check (owner=auth.uid());
create policy "games delete own" on games for delete using (owner=auth.uid());
create policy "versions read own" on game_versions for select using (exists(select 1 from games g where g.id=game_id and g.owner=auth.uid()));
create policy "likes read" on likes for select using (true);
create policy "likes own insert" on likes for insert with check (user_id=auth.uid());
create policy "likes own delete" on likes for delete using (user_id=auth.uid());
create policy "follows read" on follows for select using (true);
create policy "follows own insert" on follows for insert with check (follower=auth.uid());
create policy "follows own delete" on follows for delete using (follower=auth.uid());
create policy "comments read" on comments for select using (true);
create policy "comments own insert" on comments for insert with check (user_id=auth.uid());
create policy "comments own delete" on comments for delete using (user_id=auth.uid());
create policy "reports insert" on reports for insert with check (reporter=auth.uid());
