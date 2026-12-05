-- unkn0wntube database setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, and click Run.
-- Safe to run once on a fresh project.

-- ============================================================ tables
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_-]{3,20}$'),
  about text not null default '' check (length(about) <= 1000),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_username_lower on public.profiles (lower(username));

create table public.videos (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 11),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (length(title) between 1 and 100),
  description text not null default '' check (length(description) <= 5000),
  tags text not null default '' check (length(tags) <= 200),
  video_path text not null,
  thumb_path text,
  duration int not null default 0 check (duration >= 0),
  views int not null default 0,
  created_at timestamptz not null default now()
);
create index videos_user on public.videos (user_id);
create index videos_created on public.videos (created_at desc);

create table public.comments (
  id bigint generated always as identity primary key,
  video_id text not null references public.videos(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_video on public.comments (video_id, created_at desc);

create table public.ratings (
  video_id text not null references public.videos(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  primary key (video_id, user_id)
);

create table public.subscriptions (
  subscriber_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  channel_id uuid not null references public.profiles(id) on delete cascade,
  primary key (subscriber_id, channel_id),
  check (subscriber_id <> channel_id)
);

-- ============================================================ helpers
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- New sign-ups get a profile. The very first account becomes admin.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, is_admin)
  values (new.id, new.raw_user_meta_data ->> 'username',
          not exists (select 1 from public.profiles));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Count a view (anyone can call this; it can only add 1).
create function public.add_view(vid text) returns void
language sql security definer set search_path = '' as $$
  update public.videos set views = views + 1 where id = vid
$$;
grant execute on function public.add_view(text) to anon, authenticated;

-- Videos with uploader name and star rating, for listing pages.
create view public.video_list with (security_invoker = true) as
select v.*, p.username,
       (select avg(r.stars)::float from public.ratings r where r.video_id = v.id) as rating,
       (select count(*) from public.ratings r where r.video_id = v.id)::int as rating_count
from public.videos v join public.profiles p on p.id = v.user_id;
grant select on public.video_list to anon, authenticated;

-- ============================================================ permissions
alter table public.profiles enable row level security;
alter table public.videos enable row level security;
alter table public.comments enable row level security;
alter table public.ratings enable row level security;
alter table public.subscriptions enable row level security;

-- Base access (newer Supabase projects don't grant this automatically).
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant usage on all sequences in schema public to authenticated;
grant delete on public.videos, public.comments to authenticated;
grant select, insert, update, delete on public.ratings, public.subscriptions to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Lock columns down so nobody can edit view counts or make themselves admin.
revoke insert, update on public.profiles, public.videos, public.comments from anon, authenticated;
grant update (about) on public.profiles to authenticated;
grant insert (title, description, tags, video_path, thumb_path, duration) on public.videos to authenticated;
grant update (title, description, tags) on public.videos to authenticated;
grant insert (video_id, body) on public.comments to authenticated;
revoke all on public.ratings, public.subscriptions from anon;

create policy "read profiles" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "read videos" on public.videos for select using (true);
create policy "upload own videos" on public.videos for insert to authenticated
  with check (user_id = auth.uid()
              and video_path like auth.uid()::text || '/%'
              and (thumb_path is null or thumb_path like auth.uid()::text || '/%'));
create policy "edit own videos" on public.videos for update to authenticated
  using (user_id = auth.uid());
create policy "delete own videos or admin" on public.videos for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "read comments" on public.comments for select using (true);
create policy "post comments" on public.comments for insert to authenticated
  with check (user_id = auth.uid());
create policy "delete own, on own video, or admin" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.videos v where v.id = video_id and v.user_id = auth.uid()));

create policy "read ratings" on public.ratings for select using (true);
create policy "rate as yourself" on public.ratings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "read subscriptions" on public.subscriptions for select using (true);
create policy "subscribe as yourself" on public.subscriptions for all to authenticated
  using (subscriber_id = auth.uid()) with check (subscriber_id = auth.uid());

-- ============================================================ file storage
-- 50 MB is the biggest single upload the Supabase free plan allows.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('videos', 'videos', true, 52428800, array['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime']),
  ('thumbs', 'thumbs', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "read media" on storage.objects for select
  using (bucket_id in ('videos', 'thumbs'));
create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('videos', 'thumbs')
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own media or admin" on storage.objects for delete to authenticated
  using (bucket_id in ('videos', 'thumbs')
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
