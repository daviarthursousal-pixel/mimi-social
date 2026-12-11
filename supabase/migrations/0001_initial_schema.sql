-- mimi social · Initial Schema, RLS Policies, Triggers, RPCs & Storage
-- Execute este arquivo no SQL Editor do seu projeto Supabase (ou via Supabase CLI).

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9._]{3,24}$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 50),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_url text,
  cover_url text,
  needs_onboarding boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '' check (char_length(content) <= 600),
  image_urls text[] not null default '{}'::text[] check (cardinality(image_urls) <= 4),
  hashtags text[] not null default '{}'::text[],
  has_poll boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  constraint post_has_content check (
    char_length(trim(content)) > 0
    or cardinality(image_urls) > 0
    or has_poll
  ),
  constraint post_media_xor check (
    not (has_poll and cardinality(image_urls) > 0)
  )
);

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  post_id uuid unique not null references public.posts(id) on delete cascade,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 60),
  position smallint not null check (position between 0 and 3)
);

create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 400),
  created_at timestamptz not null default now()
);

create table if not exists public.post_reposts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.saved_posts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '' check (char_length(content) <= 600),
  image_urls text[] not null default '{}'::text[] check (cardinality(image_urls) <= 4),
  poll_options text[] not null default '{}'::text[] check (cardinality(poll_options) <= 4),
  poll_duration text check (poll_duration in ('24h', '3d', '7d', 'none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('like', 'comment', 'repost', 'follow')),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.post_comments(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 300),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_profiles_handle on public.profiles (handle);
create index if not exists idx_posts_created_at on public.posts (created_at desc);
create index if not exists idx_posts_author_created on public.posts (author_id, created_at desc);
create index if not exists idx_posts_hashtags_gin on public.posts using gin (hashtags);
create index if not exists idx_poll_options_poll on public.poll_options (poll_id, position);
create index if not exists idx_post_comments_post on public.post_comments (post_id, created_at asc);
create index if not exists idx_post_reposts_user on public.post_reposts (user_id, created_at desc);
create index if not exists idx_post_reposts_post on public.post_reposts (post_id);
create index if not exists idx_saved_posts_user on public.saved_posts (user_id, created_at desc);
create index if not exists idx_follows_following on public.follows (following_id);
create index if not exists idx_drafts_author on public.drafts (author_id, updated_at desc);
create index if not exists idx_notifications_recipient on public.notifications (recipient_id, created_at desc);

-- ============================================================================
-- 3. FUNCTIONS & TRIGGERS
-- ============================================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_drafts_updated_at on public.drafts;
create trigger trg_drafts_updated_at
  before update on public.drafts
  for each row execute function public.touch_updated_at();

-- Auto-create profile on signup (Email/Password + Google + Discord)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_handle text;
  base_handle text;
  final_handle text;
  raw_name text;
  avatar text;
  needs_setup boolean := false;
  suffix int := 0;
begin
  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Mimi'
  );
  raw_name := left(raw_name, 50);

  avatar := coalesce(
    nullif(trim(new.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data->>'picture'), '')
  );

  requested_handle := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'handle', ''), '^@+', ''));

  if requested_handle ~ '^[a-z0-9._]{3,24}$'
     and not exists (select 1 from public.profiles where handle = requested_handle) then
    final_handle := requested_handle;
    needs_setup := false;
  else
    base_handle := lower(regexp_replace(raw_name, '[^a-z0-9._]+', '', 'g'));
    if char_length(base_handle) < 3 then
      base_handle := 'mimi';
    end if;
    base_handle := left(base_handle, 18);
    final_handle := base_handle || '_' || substr(replace(new.id::text, '-', ''), 1, 4);

    while exists (select 1 from public.profiles where handle = final_handle) loop
      suffix := suffix + 1;
      final_handle := left(base_handle, 16) || '_' || suffix::text;
    end loop;

    needs_setup := true;
  end if;

  insert into public.profiles (id, handle, display_name, avatar_url, needs_onboarding)
  values (new.id, final_handle, raw_name, avatar, needs_setup)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Validate poll vote belongs to poll and poll is not expired
create or replace function public.validate_poll_vote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  poll_exp timestamptz;
  option_poll_id uuid;
begin
  select expires_at into poll_exp from public.polls where id = new.poll_id;
  if not found then
    raise exception 'Enquete não encontrada';
  end if;

  if poll_exp is not null and poll_exp <= now() then
    raise exception 'Esta enquete já encerrou';
  end if;

  select poll_id into option_poll_id from public.poll_options where id = new.option_id;
  if option_poll_id is distinct from new.poll_id then
    raise exception 'Opção inválida para esta enquete';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_poll_vote on public.poll_votes;
create trigger trg_validate_poll_vote
  before insert on public.poll_votes
  for each row execute function public.validate_poll_vote();

-- Notification helper
create or replace function public.create_notification_safe(
  p_recipient_id uuid,
  p_actor_id uuid,
  p_type text,
  p_post_id uuid default null,
  p_comment_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_recipient_id is null or p_actor_id is null or p_recipient_id = p_actor_id then
    return;
  end if;

  if exists (
    select 1 from public.blocks
    where (blocker_id = p_recipient_id and blocked_id = p_actor_id)
       or (blocker_id = p_actor_id and blocked_id = p_recipient_id)
  ) then
    return;
  end if;

  insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id)
  values (p_recipient_id, p_actor_id, p_type, p_post_id, p_comment_id);
end;
$$;

create or replace function public.notify_on_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  perform public.create_notification_safe(v_author, new.user_id, 'like', new.post_id, null);
  return new;
end;
$$;

drop trigger if exists trg_notify_like on public.post_likes;
create trigger trg_notify_like
  after insert on public.post_likes
  for each row execute function public.notify_on_like();

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  perform public.create_notification_safe(v_author, new.author_id, 'comment', new.post_id, new.id);
  return new;
end;
$$;

drop trigger if exists trg_notify_comment on public.post_comments;
create trigger trg_notify_comment
  after insert on public.post_comments
  for each row execute function public.notify_on_comment();

create or replace function public.notify_on_repost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  perform public.create_notification_safe(v_author, new.user_id, 'repost', new.post_id, null);
  return new;
end;
$$;

drop trigger if exists trg_notify_repost on public.post_reposts;
create trigger trg_notify_repost
  after insert on public.post_reposts
  for each row execute function public.notify_on_repost();

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.create_notification_safe(new.following_id, new.follower_id, 'follow', null, null);
  return new;
end;
$$;

drop trigger if exists trg_notify_follow on public.follows;
create trigger trg_notify_follow
  after insert on public.follows
  for each row execute function public.notify_on_follow();

-- ============================================================================
-- 4. RPCs FOR DISCOVERY & PROFILE STATS
-- ============================================================================

create or replace function public.get_trending_hashtags(limit_count int default 6)
returns table (tag text, post_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    t.tag,
    count(*)::bigint as post_count
  from public.posts p
  cross join lateral unnest(p.hashtags) as t(tag)
  where p.created_at >= now() - interval '30 days'
  group by t.tag
  order by post_count desc, t.tag asc
  limit greatest(1, least(limit_count, 20));
$$;

create or replace function public.get_recommended_profiles(limit_count int default 3)
returns table (
  id uuid,
  handle text,
  display_name text,
  avatar_url text,
  bio text,
  followers_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    pr.id,
    pr.handle,
    pr.display_name,
    pr.avatar_url,
    pr.bio,
    count(f.follower_id)::bigint as followers_count
  from public.profiles pr
  left join public.follows f on f.following_id = pr.id
  where (auth.uid() is null or pr.id <> auth.uid())
    and (
      auth.uid() is null
      or not exists (
        select 1 from public.follows mf
        where mf.follower_id = auth.uid() and mf.following_id = pr.id
      )
    )
    and (
      auth.uid() is null
      or not exists (
        select 1 from public.blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = pr.id)
           or (b.blocker_id = pr.id and b.blocked_id = auth.uid())
      )
    )
  group by pr.id
  order by followers_count desc, pr.created_at desc
  limit greatest(1, least(limit_count, 10));
$$;

create or replace function public.get_profile_stats(target_user_id uuid)
returns table (
  posts_count bigint,
  followers_count bigint,
  following_count bigint,
  likes_received_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    (select count(*)::bigint from public.posts p where p.author_id = target_user_id),
    (select count(*)::bigint from public.follows f where f.following_id = target_user_id),
    (select count(*)::bigint from public.follows f where f.follower_id = target_user_id),
    (
      select count(*)::bigint
      from public.post_likes pl
      join public.posts p on p.id = pl.post_id
      where p.author_id = target_user_id
    );
$$;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_reposts enable row level security;
alter table public.saved_posts enable row level security;
alter table public.follows enable row level security;
alter table public.drafts enable row level security;
alter table public.blocks enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- profiles
create policy "profiles_select_public"
  on public.profiles for select
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- posts
create policy "posts_select_visible"
  on public.posts for select
  using (
    auth.uid() is null
    or not exists (
      select 1 from public.blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = posts.author_id
    )
  );

create policy "posts_insert_own"
  on public.posts for insert
  to authenticated
  with check (auth.uid() = author_id);

create policy "posts_update_own"
  on public.posts for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

create policy "posts_delete_own"
  on public.posts for delete
  to authenticated
  using (auth.uid() = author_id);

-- polls & options
create policy "polls_select_visible"
  on public.polls for select
  using (exists (select 1 from public.posts p where p.id = polls.post_id));

create policy "polls_insert_own"
  on public.polls for insert
  to authenticated
  with check (
    exists (select 1 from public.posts p where p.id = polls.post_id and p.author_id = auth.uid())
  );

create policy "polls_delete_own"
  on public.polls for delete
  to authenticated
  using (
    exists (select 1 from public.posts p where p.id = polls.post_id and p.author_id = auth.uid())
  );

create policy "poll_options_select_visible"
  on public.poll_options for select
  using (exists (select 1 from public.polls pl where pl.id = poll_options.poll_id));

create policy "poll_options_insert_own"
  on public.poll_options for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_options.poll_id and p.author_id = auth.uid()
    )
  );

-- poll_votes (locked once cast)
create policy "poll_votes_select_visible"
  on public.poll_votes for select
  using (exists (select 1 from public.polls pl where pl.id = poll_votes.poll_id));

create policy "poll_votes_insert_own"
  on public.poll_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

-- likes
create policy "post_likes_select_public"
  on public.post_likes for select
  using (true);

create policy "post_likes_insert_own"
  on public.post_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "post_likes_delete_own"
  on public.post_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- comments
create policy "post_comments_select_visible"
  on public.post_comments for select
  using (
    auth.uid() is null
    or not exists (
      select 1 from public.blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = post_comments.author_id
    )
  );

create policy "post_comments_insert_own"
  on public.post_comments for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and not exists (
      select 1
      from public.posts p
      join public.blocks b on b.blocker_id = p.author_id
      where p.id = post_comments.post_id and b.blocked_id = auth.uid()
    )
  );

create policy "post_comments_delete_author_or_post_owner"
  on public.post_comments for delete
  to authenticated
  using (
    auth.uid() = author_id
    or exists (
      select 1 from public.posts p
      where p.id = post_comments.post_id and p.author_id = auth.uid()
    )
  );

-- reposts
create policy "post_reposts_select_visible"
  on public.post_reposts for select
  using (
    auth.uid() is null
    or not exists (
      select 1 from public.blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = post_reposts.user_id
    )
  );

create policy "post_reposts_insert_own"
  on public.post_reposts for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "post_reposts_delete_own"
  on public.post_reposts for delete
  to authenticated
  using (auth.uid() = user_id);

-- saved_posts
create policy "saved_posts_own"
  on public.saved_posts for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- follows
create policy "follows_select_public"
  on public.follows for select
  using (true);

create policy "follows_insert_own"
  on public.follows for insert
  to authenticated
  with check (auth.uid() = follower_id);

create policy "follows_delete_own"
  on public.follows for delete
  to authenticated
  using (auth.uid() = follower_id);

-- drafts
create policy "drafts_own"
  on public.drafts for all
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

-- blocks
create policy "blocks_own"
  on public.blocks for all
  to authenticated
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

-- notifications
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (
    auth.uid() = recipient_id
    and not exists (
      select 1 from public.blocks b
      where b.blocker_id = auth.uid() and b.blocked_id = notifications.actor_id
    )
  );

create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

-- reports
create policy "reports_insert_own"
  on public.reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

create policy "reports_select_own"
  on public.reports for select
  to authenticated
  using (auth.uid() = reporter_id);

-- ============================================================================
-- 6. REALTIME & STORAGE
-- ============================================================================

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "media_public_read"
  on storage.objects for select
  using (bucket_id = 'media');

create policy "media_auth_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "media_auth_update_own_folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "media_auth_delete_own_folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 7. ROLE GRANTS
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select on
  public.profiles,
  public.posts,
  public.polls,
  public.poll_options,
  public.poll_votes,
  public.post_likes,
  public.post_comments,
  public.post_reposts,
  public.follows
to anon, authenticated;

grant select, insert, update, delete on
  public.profiles,
  public.posts,
  public.polls,
  public.poll_options,
  public.poll_votes,
  public.post_likes,
  public.post_comments,
  public.post_reposts,
  public.saved_posts,
  public.follows,
  public.drafts,
  public.blocks,
  public.notifications,
  public.reports
to authenticated;

grant usage, select on all sequences in schema public to anon, authenticated;

grant execute on function
  public.get_trending_hashtags(int),
  public.get_recommended_profiles(int),
  public.get_profile_stats(uuid)
to anon, authenticated;
