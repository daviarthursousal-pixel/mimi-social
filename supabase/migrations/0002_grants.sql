-- Concede permissões de tabela/função para os papéis anon e authenticated do Supabase
-- (RLS continua controlando exatamente quais linhas cada usuário pode ler/alterar)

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

-- Backfill de perfis para contas criadas antes dos grants/trigger
insert into public.profiles (id, handle, display_name, avatar_url, needs_onboarding)
select
  u.id,
  case
    when lower(regexp_replace(coalesce(u.raw_user_meta_data->>'handle', ''), '^@+', '')) ~ '^[a-z0-9._]{3,24}$'
      then lower(regexp_replace(u.raw_user_meta_data->>'handle', '^@+', ''))
    else 'mimi_' || substr(replace(u.id::text, '-', ''), 1, 6)
  end,
  left(
    coalesce(
      nullif(trim(u.raw_user_meta_data->>'display_name'), ''),
      nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(u.raw_user_meta_data->>'name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Mimi'
    ),
    50
  ),
  coalesce(
    nullif(trim(u.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(u.raw_user_meta_data->>'picture'), '')
  ),
  not (lower(regexp_replace(coalesce(u.raw_user_meta_data->>'handle', ''), '^@+', '')) ~ '^[a-z0-9._]{3,24}$')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
