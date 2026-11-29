-- Ruins of Time campaign portal: database, storage and security rules.
-- Paste this whole file into the Supabase SQL editor once and run it.
-- It is safe to read top to bottom: every table has row-level security, so the
-- public "anon" key in play/js/config.js can only do what these policies allow.

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Adventurer'
    check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

-- Every new sign-in gets a profile named after the part of their email before the @.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(split_part(new.email, '@', 1), ''), 'Adventurer'), 40))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- campaigns
-- Six-character join codes without look-alike characters (no I, L, O, 0, 1).
create or replace function public.new_join_code()
returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 6)
$$;

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  gm_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  join_code text not null unique default public.new_join_code(),
  map_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_members (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('gm', 'player')),
  joined_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index if not exists campaign_members_user_idx on public.campaign_members (user_id);

-- The GM is added as a member of their own campaign automatically.
create or replace function public.add_gm_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.gm_id, 'gm')
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_campaign_created on public.campaigns;
create trigger on_campaign_created
  after insert on public.campaigns
  for each row execute function public.add_gm_member();

-- Membership checks used by the policies below. SECURITY DEFINER so a policy on
-- campaign_members can ask about campaign_members without recursing.
create or replace function public.is_member(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id = cid and m.user_id = (select auth.uid())
  )
$$;

create or replace function public.is_gm(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaigns c
    where c.id = cid and c.gm_id = (select auth.uid())
  )
$$;

-- Storage paths look like "<campaign id>/<file>", so uploads check the folder name.
create or replace function public.is_member_path(folder text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaign_members m
    where m.campaign_id::text = folder and m.user_id = (select auth.uid())
  )
$$;

-- Players join with a code; this is the only way to become a player.
create or replace function public.join_campaign(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cid uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first';
  end if;
  select c.id into cid from public.campaigns c where c.join_code = upper(trim(code));
  if cid is null then
    raise exception 'No campaign has that code';
  end if;
  insert into public.campaign_members (campaign_id, user_id, role)
  values (cid, (select auth.uid()), 'player')
  on conflict do nothing;
  return cid;
end $$;

revoke execute on function public.join_campaign(text) from public, anon;
grant execute on function public.join_campaign(text) to authenticated;

-- ---------------------------------------------------------------- tokens
-- Pieces on the 50 x 50 hex board. x is the column, y the row (odd rows shifted right).
create table if not exists public.tokens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  owner_id uuid default auth.uid() references public.profiles(id) on delete set null,
  kind text not null default 'character' check (kind in ('character', 'monster', 'npc')),
  name text not null default '' check (char_length(name) <= 40),
  image_url text,
  x int not null default 25 check (x between 0 and 49),
  y int not null default 25 check (y between 0 and 49),
  updated_at timestamptz not null default now()
);
create index if not exists tokens_campaign_idx on public.tokens (campaign_id);

-- ---------------------------------------------------------------- messages
-- recipient_id null = everyone in the campaign; otherwise a private message.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recipient_id uuid references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_campaign_idx on public.messages (campaign_id, created_at);

-- ---------------------------------------------------------------- row-level security
alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.tokens enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles readable when signed in" on public.profiles;
create policy "profiles readable when signed in" on public.profiles
  for select to authenticated using (true);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "members see campaign" on public.campaigns;
create policy "members see campaign" on public.campaigns
  for select to authenticated
  using (gm_id = (select auth.uid()) or public.is_member(id));
drop policy if exists "anyone signed in can start a campaign" on public.campaigns;
create policy "anyone signed in can start a campaign" on public.campaigns
  for insert to authenticated with check (gm_id = (select auth.uid()));
drop policy if exists "gm edits campaign" on public.campaigns;
create policy "gm edits campaign" on public.campaigns
  for update to authenticated
  using (gm_id = (select auth.uid())) with check (gm_id = (select auth.uid()));
drop policy if exists "gm deletes campaign" on public.campaigns;
create policy "gm deletes campaign" on public.campaigns
  for delete to authenticated using (gm_id = (select auth.uid()));

drop policy if exists "members see members" on public.campaign_members;
create policy "members see members" on public.campaign_members
  for select to authenticated using (public.is_member(campaign_id));
drop policy if exists "players leave, gm removes players" on public.campaign_members;
create policy "players leave, gm removes players" on public.campaign_members
  for delete to authenticated
  using (role = 'player' and (user_id = (select auth.uid()) or public.is_gm(campaign_id)));

drop policy if exists "members see tokens" on public.tokens;
create policy "members see tokens" on public.tokens
  for select to authenticated using (public.is_member(campaign_id));
drop policy if exists "gm adds any token, players add their character" on public.tokens;
create policy "gm adds any token, players add their character" on public.tokens
  for insert to authenticated with check (
    public.is_gm(campaign_id)
    or (public.is_member(campaign_id) and owner_id = (select auth.uid()) and kind = 'character')
  );
drop policy if exists "gm moves any token, players move their own" on public.tokens;
create policy "gm moves any token, players move their own" on public.tokens
  for update to authenticated
  using (public.is_gm(campaign_id) or owner_id = (select auth.uid()))
  with check (
    public.is_gm(campaign_id)
    or (public.is_member(campaign_id) and owner_id = (select auth.uid()) and kind = 'character')
  );
drop policy if exists "gm removes any token, players remove their own" on public.tokens;
create policy "gm removes any token, players remove their own" on public.tokens
  for delete to authenticated
  using (public.is_gm(campaign_id) or owner_id = (select auth.uid()));

-- Private messages are visible only to the sender and the recipient.
drop policy if exists "read public and own private messages" on public.messages;
create policy "read public and own private messages" on public.messages
  for select to authenticated using (
    public.is_member(campaign_id)
    and (recipient_id is null or sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  );
drop policy if exists "members send messages" on public.messages;
create policy "members send messages" on public.messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and public.is_member(campaign_id)
    and (
      recipient_id is null
      or exists (select 1 from public.campaign_members m
                 where m.campaign_id = messages.campaign_id and m.user_id = messages.recipient_id)
    )
  );

-- ---------------------------------------------------------------- image storage
-- Public-read bucket: files have unguessable paths, and only campaign members can upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-files', 'campaign-files', true, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "campaign members upload images" on storage.objects;
create policy "campaign members upload images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campaign-files' and public.is_member_path((storage.foldername(name))[1]));

-- ---------------------------------------------------------------- live updates
do $$
declare t text;
begin
  foreach t in array array['tokens', 'messages', 'campaigns', 'campaign_members'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
