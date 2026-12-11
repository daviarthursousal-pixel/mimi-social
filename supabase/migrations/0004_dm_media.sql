-- mimi social · Direct Message Media (Images & Videos) (Migration 0004)
-- Execute este arquivo no SQL Editor do seu projeto Supabase depois da 0003.

-- ============================================================================
-- 1. DIRECT MESSAGES MEDIA COLUMNS
-- ============================================================================

alter table public.direct_messages
  add column if not exists media_url text,
  add column if not exists media_type text;

alter table public.direct_messages
  drop constraint if exists direct_messages_content_check;

alter table public.direct_messages
  alter column content set default '';

alter table public.direct_messages
  add constraint direct_messages_content_check
  check (char_length(content) <= 1000);

alter table public.direct_messages
  drop constraint if exists direct_messages_media_type_check;

alter table public.direct_messages
  add constraint direct_messages_media_type_check
  check (media_type is null or media_type in ('image', 'video'));

alter table public.direct_messages
  drop constraint if exists direct_messages_has_body;

alter table public.direct_messages
  add constraint direct_messages_has_body
  check (char_length(trim(content)) > 0 or media_url is not null);

alter table public.direct_messages
  drop constraint if exists direct_messages_media_pair;

alter table public.direct_messages
  add constraint direct_messages_media_pair
  check (
    (media_url is null and media_type is null)
    or (media_url is not null and media_type is not null)
  );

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
     or new.media_url is distinct from old.media_url
     or new.media_type is distinct from old.media_type
     or new.created_at is distinct from old.created_at then
    raise exception 'Apenas o status de leitura da mensagem pode ser atualizado';
  end if;
  return new;
end;
$$;

-- ============================================================================
-- 2. EXPAND MEDIA STORAGE BUCKET FOR VIDEOS (UP TO 50 MB)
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
