-- Blockforge part 2. Run AFTER schema.sql, in Supabase SQL Editor. (Assets, marketplace, moderation, wallet, game passes.)
insert into storage.buckets (id,name,public,file_size_limit) values ('assets','assets',true,5242880) on conflict (id) do nothing;
create policy "assets public read" on storage.objects for select using (bucket_id='assets');
create policy "assets own upload" on storage.objects for insert to authenticated with check (bucket_id='assets' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "assets own delete" on storage.objects for delete to authenticated using (bucket_id='assets' and (storage.foldername(name))[1]=auth.uid()::text);

-- Moderators are added by you in the Table Editor (insert a profile id here). Users cannot add themselves.
create table moderators(user_id uuid primary key references profiles on delete cascade);
alter table moderators enable row level security;

create table assets(
  id uuid primary key default gen_random_uuid(), owner uuid not null references profiles on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null check (kind in ('model','texture','sound','script')),
  path text not null, mtl_path text, folder text default '' check (char_length(folder) <= 40),
  visibility text not null default 'private' check (visibility in ('private','public')),
  license text not null default 'Blockforge-free' check (license in ('CC0','CC-BY','Blockforge-free')),
  hidden boolean not null default false, likes int not null default 0, uses int not null default 0,
  size int default 0, created_at timestamptz default now());
create table asset_likes(user_id uuid references profiles on delete cascade, asset_id uuid references assets on delete cascade, primary key(user_id, asset_id));
alter table assets enable row level security; alter table asset_likes enable row level security;
create policy "assets read" on assets for select using ((visibility='public' and not hidden) or owner=auth.uid());
create policy "assets insert own" on assets for insert with check (owner=auth.uid());
create policy "assets update own" on assets for update using (owner=auth.uid()) with check (owner=auth.uid());
create policy "assets delete own" on assets for delete using (owner=auth.uid());
create policy "assets mods update" on assets for update using (exists(select 1 from moderators m where m.user_id=auth.uid()));
create policy "assets mods read" on assets for select using (exists(select 1 from moderators m where m.user_id=auth.uid()));
create policy "likes read" on asset_likes for select using (true);
create policy "likes insert own" on asset_likes for insert with check (user_id=auth.uid());
create policy "likes delete own" on asset_likes for delete using (user_id=auth.uid());
create policy "mods read reports" on reports for select using (exists(select 1 from moderators m where m.user_id=auth.uid()));
create policy "mods delete comments" on comments for delete using (exists(select 1 from moderators m where m.user_id=auth.uid()));

create function lock_hidden() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.hidden is distinct from old.hidden and not exists(select 1 from moderators m where m.user_id=auth.uid()) then new.hidden:=old.hidden; end if; return new; end $$;
create trigger assets_lock_hidden before update on assets for each row execute function lock_hidden();
create function bump_asset_likes() returns trigger language plpgsql security definer set search_path=public as $$
begin if tg_op='INSERT' then update assets set likes=likes+1 where id=new.asset_id; else update assets set likes=greatest(likes-1,0) where id=old.asset_id; end if; return null; end $$;
create trigger asset_likes_count after insert or delete on asset_likes for each row execute function bump_asset_likes();
create function inc_asset_use(aid uuid) returns void language sql security definer set search_path=public as
$$ update assets set uses=uses+1 where id=aid and not hidden and (visibility='public' or owner=auth.uid()) $$;

-- Virtual currency ("Forge Coins"). No real money: payments need a payment provider and compliance work first.
create table wallets(user_id uuid primary key references profiles on delete cascade, balance int not null default 100 check (balance >= 0), last_bonus timestamptz);
create table game_passes(id uuid primary key default gen_random_uuid(), game_id uuid not null references games on delete cascade,
  name text not null check (char_length(name) between 1 and 40), price int not null check (price between 0 and 100000), description text default '', created_at timestamptz default now(), unique(game_id, name));
create table purchases(id bigserial primary key, user_id uuid not null references profiles on delete cascade, pass_id uuid not null references game_passes on delete cascade, price int not null, created_at timestamptz default now(), unique(user_id, pass_id));
create table ledger(id bigserial primary key, user_id uuid references profiles on delete cascade, delta int not null, reason text not null, ref text, created_at timestamptz default now());
alter table wallets enable row level security; alter table game_passes enable row level security; alter table purchases enable row level security; alter table ledger enable row level security;
create policy "wallet own" on wallets for select using (user_id=auth.uid());
create policy "ledger own" on ledger for select using (user_id=auth.uid());
create policy "passes read" on game_passes for select using (exists(select 1 from games g where g.id=game_id and (g.published or g.owner=auth.uid())));
create policy "passes manage" on game_passes for all using (exists(select 1 from games g where g.id=game_id and g.owner=auth.uid())) with check (exists(select 1 from games g where g.id=game_id and g.owner=auth.uid()));
create policy "purchases own or seller" on purchases for select using (user_id=auth.uid() or exists(select 1 from game_passes p join games g on g.id=p.game_id where p.id=pass_id and g.owner=auth.uid()));

create function my_wallet() returns int language plpgsql security definer set search_path=public as $$
declare b int; begin if auth.uid() is null then return null; end if; insert into wallets(user_id) values (auth.uid()) on conflict do nothing; select balance into b from wallets where user_id=auth.uid(); return b; end $$;
create function daily_bonus() returns text language plpgsql security definer set search_path=public as $$
begin if auth.uid() is null then return 'login'; end if; insert into wallets(user_id) values (auth.uid()) on conflict do nothing;
  update wallets set balance=balance+50, last_bonus=now() where user_id=auth.uid() and (last_bonus is null or last_bonus < now()-interval '24 hours');
  if not found then return 'come back later'; end if; insert into ledger(user_id,delta,reason) values (auth.uid(),50,'daily bonus'); return 'ok'; end $$;
create function buy_pass(p_pass uuid) returns text language plpgsql security definer set search_path=public as $$
declare v_uid uuid := auth.uid(); v_p game_passes; v_g games; v_bal int; v_fee int;
begin
  if v_uid is null then return 'login'; end if;
  select * into v_p from game_passes where id=p_pass; if not found then return 'missing'; end if;
  select * into v_g from games where id=v_p.game_id and published; if not found then return 'unavailable'; end if;
  if v_g.owner=v_uid then return 'this is your own game'; end if;
  if exists(select 1 from purchases where user_id=v_uid and pass_id=p_pass) then return 'already owned'; end if;
  insert into wallets(user_id) values (v_uid) on conflict do nothing; insert into wallets(user_id) values (v_g.owner) on conflict do nothing;
  select balance into v_bal from wallets where user_id=v_uid for update;
  if v_bal < v_p.price then return 'not enough coins'; end if;
  v_fee := floor(v_p.price*0.1);
  update wallets set balance=balance-v_p.price where user_id=v_uid;
  update wallets set balance=balance+(v_p.price-v_fee) where user_id=v_g.owner;
  insert into purchases(user_id,pass_id,price) values (v_uid,p_pass,v_p.price);
  insert into ledger(user_id,delta,reason,ref) values (v_uid,-v_p.price,'pass purchase',p_pass::text),(v_g.owner,v_p.price-v_fee,'pass sale (90%)',p_pass::text);
  return 'ok';
end $$;
