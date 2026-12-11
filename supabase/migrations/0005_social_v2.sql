-- mimi social · Quotes, Post Videos & @Mentions Notifications (Migration 0005)
-- Execute este arquivo no SQL Editor do seu projeto Supabase depois das migrações anteriores.

-- ============================================================================
-- 1. POSTS: VIDEO_URL & QUOTED_POST_ID
-- ============================================================================

alter table public.posts
  add column if not exists video_url text,
  add column if not exists quoted_post_id uuid references public.posts(id) on delete set null;

create index if not exists idx_posts_quoted_post
  on public.posts (quoted_post_id)
  where quoted_post_id is not null;

alter table public.posts
  drop constraint if exists post_has_content;

alter table public.posts
  add constraint post_has_content check (
    char_length(trim(content)) > 0
    or cardinality(image_urls) > 0
    or video_url is not null
    or has_poll
    or quoted_post_id is not null
  );

alter table public.posts
  drop constraint if exists post_media_xor;

alter table public.posts
  add constraint post_media_xor check (
    not (has_poll and (cardinality(image_urls) > 0 or video_url is not null))
    and not (video_url is not null and cardinality(image_urls) > 0)
  );

-- ============================================================================
-- 2. NOTIFICATIONS FOR MENTIONS & QUOTES
-- ============================================================================

alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment', 'reply', 'repost', 'quote', 'mention', 'follow'));

create or replace function public.notify_mentions_in_text(
  p_text text,
  p_actor_id uuid,
  p_post_id uuid,
  p_comment_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m text[];
  v_handle text;
  v_target_id uuid;
begin
  if p_text is null or char_length(trim(p_text)) = 0 then
    return;
  end if;

  for m in
    select distinct regexp_matches(lower(p_text), '(?:^|[^a-z0-9._])@([a-z0-9._]{3,24})', 'g')
  loop
    v_handle := m[1];
    select id into v_target_id
    from public.profiles
    where handle = v_handle;

    if v_target_id is not null and v_target_id <> p_actor_id then
      perform public.create_notification_safe(
        v_target_id,
        p_actor_id,
        'mention',
        p_post_id,
        p_comment_id
      );
    end if;
  end loop;
end;
$$;

create or replace function public.notify_on_post_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quoted_author uuid;
begin
  if new.quoted_post_id is not null then
    select author_id into v_quoted_author
    from public.posts
    where id = new.quoted_post_id;

    if v_quoted_author is not null then
      perform public.create_notification_safe(
        v_quoted_author,
        new.author_id,
        'quote',
        new.id,
        null
      );
    end if;
  end if;

  perform public.notify_mentions_in_text(new.content, new.author_id, new.id, null);
  return new;
end;
$$;

drop trigger if exists trg_notify_post_insert on public.posts;
create trigger trg_notify_post_insert
  after insert on public.posts
  for each row execute function public.notify_on_post_insert();

create or replace function public.notify_on_comment_mentions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_mentions_in_text(new.content, new.author_id, new.post_id, new.id);
  return new;
end;
$$;

drop trigger if exists trg_notify_comment_mentions on public.post_comments;
create trigger trg_notify_comment_mentions
  after insert on public.post_comments
  for each row execute function public.notify_on_comment_mentions();

-- ============================================================================
-- 3. ENSURE VIDEO SUPPORT IN MEDIA STORAGE BUCKET
-- ============================================================================

update storage.buckets
set
  file_size_limit = 52428800,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
where id = 'media';
