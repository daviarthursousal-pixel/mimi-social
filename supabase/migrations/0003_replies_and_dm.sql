-- mimi social · Comment Replies & Direct Messages (Migration 0003)
-- Execute este arquivo no SQL Editor do seu projeto Supabase.

-- ============================================================================
-- 1. COMMENT REPLIES (parent_id on post_comments)
-- ============================================================================

alter table public.post_comments
  add column if not exists parent_id uuid references public.post_comments(id) on delete cascade;

create index if not exists idx_post_comments_parent
  on public.post_comments (parent_id, created_at asc);

create or replace function public.validate_comment_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent_post_id uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'Um comentário não pode responder a si mesmo';
  end if;

  select post_id into v_parent_post_id
  from public.post_comments
  where id = new.parent_id;

  if not found or v_parent_post_id is distinct from new.post_id then
    raise exception 'Comentário pai inválido para este post';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_comment_reply on public.post_comments;
create trigger trg_validate_comment_reply
  before insert on public.post_comments
  for each row execute function public.validate_comment_reply();

-- Allow 'reply' notification type
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment', 'reply', 'repost', 'follow'));

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post_author uuid;
  v_parent_author uuid;
begin
  select author_id into v_post_author
  from public.posts
  where id = new.post_id;

  if new.parent_id is not null then
    select author_id into v_parent_author
    from public.post_comments
    where id = new.parent_id;

    perform public.create_notification_safe(
      v_parent_author,
      new.author_id,
      'reply',
      new.post_id,
      new.id
    );

    if v_post_author is distinct from v_parent_author then
      perform public.create_notification_safe(
        v_post_author,
        new.author_id,
        'comment',
        new.post_id,
        new.id
      );
    end if;
  else
    perform public.create_notification_safe(
      v_post_author,
      new.author_id,
      'comment',
      new.post_id,
      new.id
    );
  end if;

  return new;
end;
$$;

-- ============================================================================
-- 2. DIRECT MESSAGES (mensagens privadas)
-- ============================================================================

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 1000),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists idx_dm_sender_created
  on public.direct_messages (sender_id, created_at desc);

create index if not exists idx_dm_recipient_created
  on public.direct_messages (recipient_id, created_at desc);

create index if not exists idx_dm_unread
  on public.direct_messages (recipient_id, read_at)
  where read_at is null;

create or replace function public.protect_direct_message_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.sender_id is distinct from old.sender_id
     or new.recipient_id is distinct from old.recipient_id
     or new.content is distinct from old.content
     or new.created_at is distinct from old.created_at then
    raise exception 'Apenas o status de leitura da mensagem pode ser atualizado';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_dm_update on public.direct_messages;
create trigger trg_protect_dm_update
  before update on public.direct_messages
  for each row execute function public.protect_direct_message_update();

alter table public.direct_messages enable row level security;

drop policy if exists "dm_select_participants" on public.direct_messages;
create policy "dm_select_participants"
  on public.direct_messages for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "dm_insert_sender" on public.direct_messages;
create policy "dm_insert_sender"
  on public.direct_messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and sender_id <> recipient_id
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = sender_id and b.blocked_id = recipient_id)
         or (b.blocker_id = recipient_id and b.blocked_id = sender_id)
    )
  );

drop policy if exists "dm_update_recipient_read" on public.direct_messages;
create policy "dm_update_recipient_read"
  on public.direct_messages for update
  to authenticated
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

drop policy if exists "dm_delete_sender" on public.direct_messages;
create policy "dm_delete_sender"
  on public.direct_messages for delete
  to authenticated
  using (auth.uid() = sender_id);

grant select, insert, update, delete on public.direct_messages to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'direct_messages'
  ) then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end $$;
