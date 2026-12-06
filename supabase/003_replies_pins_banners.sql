-- HEVTUBE upgrade 3: comment replies, pinned comments, channel banners.
-- Run after 002_owner_tools.sql (Supabase > SQL Editor > paste > Run).

-- Comment replies
alter table public.comments
  add column if not exists parent_id bigint references public.comments(id) on delete cascade;
create index if not exists comments_parent on public.comments (parent_id);
grant insert (parent_id) on public.comments to authenticated;

-- A reply must be on the same video as the comment it answers.
create or replace function public.check_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.comments c where c.id = new.parent_id and c.video_id = new.video_id and c.parent_id is null
  ) then raise exception 'You can only reply to a top-level comment on the same video'; end if;
  return new;
end $$;
drop trigger if exists comments_check_reply on public.comments;
create trigger comments_check_reply before insert on public.comments
  for each row execute function public.check_reply();

-- Pinned comment (the video's uploader picks one)
alter table public.videos
  add column if not exists pinned_comment bigint references public.comments(id) on delete set null;
grant update (pinned_comment) on public.videos to authenticated;

-- Channel banner image (stored in the avatars bucket, in the user's own folder)
alter table public.profiles add column if not exists banner_path text;
alter table public.profiles drop constraint if exists banner_in_own_folder;
alter table public.profiles add constraint banner_in_own_folder
  check (banner_path is null or banner_path like id::text || '/%');
grant update (banner_path) on public.profiles to authenticated;

-- Refresh the listing view so it includes the new video column.
drop view if exists public.video_list;
create view public.video_list with (security_invoker = true) as
select v.*, p.username, p.avatar_path, p.verified, p.banned as uploader_banned,
       (select avg(r.stars)::float from public.ratings r where r.video_id = v.id) as rating,
       (select count(*) from public.ratings r where r.video_id = v.id)::int as rating_count,
       (select count(*) from public.comments c where c.video_id = v.id)::int as comment_count
from public.videos v join public.profiles p on p.id = v.user_id;
grant select on public.video_list to anon, authenticated;
