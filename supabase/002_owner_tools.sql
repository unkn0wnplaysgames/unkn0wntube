-- unkn0wntube upgrade 2: owner/admin tools, bans, reports, avatars,
-- categories, favorites, featured videos and a site announcement.
-- Run after setup.sql (Supabase > SQL Editor > paste > Run).

-- ============================================================ profiles
alter table public.profiles
  add column if not exists is_owner boolean not null default false,
  add column if not exists banned boolean not null default false,
  add column if not exists ban_reason text not null default '',
  add column if not exists verified boolean not null default false,
  add column if not exists avatar_path text;

-- The first account ever made is the owner.
update public.profiles set is_owner = true, is_admin = true
where id = (select id from public.profiles order by created_at limit 1)
  and not exists (select 1 from public.profiles where is_owner);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare is_first boolean := not exists (select 1 from public.profiles);
begin
  insert into public.profiles (id, username, is_admin, is_owner)
  values (new.id, new.raw_user_meta_data ->> 'username', is_first, is_first);
  return new;
end $$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_owner from public.profiles where id = auth.uid()), false)
$$;
create or replace function public.can_post() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select not banned from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.is_owner(), public.can_post() to anon, authenticated;

grant update (about, avatar_path) on public.profiles to authenticated;
alter table public.profiles drop constraint if exists avatar_in_own_folder;
alter table public.profiles add constraint avatar_in_own_folder
  check (avatar_path is null or avatar_path like id::text || '/%');

-- ============================================================ videos
alter table public.videos
  add column if not exists category text not null default 'Other',
  add column if not exists featured boolean not null default false;
alter table public.videos drop constraint if exists videos_category_check;
alter table public.videos add constraint videos_category_check check (category in
  ('Gaming', 'Music', 'Comedy', 'Animation', 'Sports', 'Tech', 'Vlogs', 'Pets', 'Other'));
grant insert (category) on public.videos to authenticated;
grant update (category) on public.videos to authenticated;

drop view if exists public.video_list;
create view public.video_list with (security_invoker = true) as
select v.*, p.username, p.avatar_path, p.verified, p.banned as uploader_banned,
       (select avg(r.stars)::float from public.ratings r where r.video_id = v.id) as rating,
       (select count(*) from public.ratings r where r.video_id = v.id)::int as rating_count,
       (select count(*) from public.comments c where c.video_id = v.id)::int as comment_count
from public.videos v join public.profiles p on p.id = v.user_id;
grant select on public.video_list to anon, authenticated;

-- ============================================================ favorites
create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  video_id text not null references public.videos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
alter table public.favorites enable row level security;
grant select on public.favorites to anon, authenticated;
grant insert, delete on public.favorites to authenticated;
drop policy if exists "read favorites" on public.favorites;
drop policy if exists "favorite as yourself" on public.favorites;
drop policy if exists "unfavorite as yourself" on public.favorites;
create policy "read favorites" on public.favorites for select using (true);
create policy "favorite as yourself" on public.favorites for insert to authenticated
  with check (user_id = auth.uid() and public.can_post());
create policy "unfavorite as yourself" on public.favorites for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================ reports
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  video_id text not null references public.videos(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reason text not null check (length(reason) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, delete on public.reports to authenticated;
grant insert (video_id, reason) on public.reports to authenticated;
grant usage on all sequences in schema public to authenticated;
drop policy if exists "file reports" on public.reports;
drop policy if exists "admins read reports" on public.reports;
drop policy if exists "admins clear reports" on public.reports;
create policy "file reports" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.can_post());
create policy "admins read reports" on public.reports for select to authenticated
  using (public.is_admin());
create policy "admins clear reports" on public.reports for delete to authenticated
  using (public.is_admin());

-- ============================================================ site settings
create table if not exists public.site_settings (
  id int primary key check (id = 1),
  announcement text not null default '' check (length(announcement) <= 300)
);
insert into public.site_settings (id) values (1) on conflict do nothing;
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant update (announcement) on public.site_settings to authenticated;
drop policy if exists "read settings" on public.site_settings;
drop policy if exists "admins edit settings" on public.site_settings;
create policy "read settings" on public.site_settings for select using (true);
create policy "admins edit settings" on public.site_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============================================================ banned users can't post
drop policy if exists "upload own videos" on public.videos;
create policy "upload own videos" on public.videos for insert to authenticated
  with check (user_id = auth.uid() and public.can_post()
              and video_path like auth.uid()::text || '/%'
              and (thumb_path is null or thumb_path like auth.uid()::text || '/%'));
drop policy if exists "edit own videos" on public.videos;
create policy "edit own videos" on public.videos for update to authenticated
  using (user_id = auth.uid() and public.can_post());

drop policy if exists "post comments" on public.comments;
create policy "post comments" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_post());

drop policy if exists "rate as yourself" on public.ratings;
create policy "rate as yourself" on public.ratings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_post());

drop policy if exists "subscribe as yourself" on public.subscriptions;
create policy "subscribe as yourself" on public.subscriptions for all to authenticated
  using (subscriber_id = auth.uid()) with check (subscriber_id = auth.uid() and public.can_post());

drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and public.can_post());

-- ============================================================ admin actions
-- Ban or unban. Admins can ban regular users; only the owner can ban admins.
-- Nobody can ban the owner.
create or replace function public.admin_set_ban(target uuid, ban boolean, reason text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not public.is_admin() then raise exception 'Only admins can do that'; end if;
  select * into t from public.profiles where id = target;
  if not found then raise exception 'No such user'; end if;
  if t.is_owner then raise exception 'The owner can''t be banned'; end if;
  if t.is_admin and not public.is_owner() then raise exception 'Only the owner can ban an admin'; end if;
  update public.profiles
     set banned = ban, ban_reason = case when ban then left(coalesce(reason, ''), 300) else '' end,
         is_admin = case when ban then false else is_admin end
   where id = target;
end $$;

-- Make someone an admin or take it away (owner only).
create or replace function public.admin_set_admin(target uuid, make_admin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can change admins'; end if;
  update public.profiles set is_admin = make_admin
   where id = target and not is_owner and not banned;
end $$;

create or replace function public.admin_set_verified(target uuid, on_ boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do that'; end if;
  update public.profiles set verified = on_ where id = target;
end $$;

create or replace function public.admin_set_featured(vid text, on_ boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do that'; end if;
  update public.videos set featured = on_ where id = vid;
end $$;

-- Rename a user (admins), e.g. for offensive usernames.
create or replace function public.admin_rename(target uuid, new_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do that'; end if;
  if exists (select 1 from public.profiles where id = target and is_owner) and not public.is_owner() then
    raise exception 'Only the owner can rename the owner';
  end if;
  update public.profiles set username = new_name where id = target;
end $$;

revoke execute on function public.admin_set_ban(uuid, boolean, text), public.admin_set_admin(uuid, boolean),
  public.admin_set_verified(uuid, boolean), public.admin_set_featured(text, boolean),
  public.admin_rename(uuid, text) from public, anon;
grant execute on function public.admin_set_ban(uuid, boolean, text), public.admin_set_admin(uuid, boolean),
  public.admin_set_verified(uuid, boolean), public.admin_set_featured(text, boolean),
  public.admin_rename(uuid, text) to authenticated;

-- ============================================================ avatars storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "read media" on storage.objects;
drop policy if exists "upload to own folder" on storage.objects;
drop policy if exists "delete own media or admin" on storage.objects;
drop policy if exists "replace own avatar" on storage.objects;
create policy "read media" on storage.objects for select
  using (bucket_id in ('videos', 'thumbs', 'avatars'));
create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('videos', 'thumbs', 'avatars') and public.can_post()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "replace own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own media or admin" on storage.objects for delete to authenticated
  using (bucket_id in ('videos', 'thumbs', 'avatars')
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
