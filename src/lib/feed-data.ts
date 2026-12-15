import type { SupabaseClient } from "@supabase/supabase-js";
import { computeForYouScore, PAGE_SIZE } from "@/lib/format";
import { extractQuoteFromContent } from "@/lib/quote-fallback";
import type {
  CommentView,
  DraftView,
  FeedTab,
  NotificationView,
  PollView,
  PostView,
  Profile,
  ProfileStats,
  QuotedPostView,
  RecommendedProfile,
  TrendingTag,
} from "@/types/database";

interface RawPostRow {
  id: string;
  author_id: string;
  content: string;
  image_urls: string[];
  video_url?: string | null;
  quoted_post_id?: string | null;
  hashtags: string[];
  has_poll: boolean;
  edited_at: string | null;
  created_at: string;
  author: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url"> | null;
}

export function isMissingV2PostColumnError(
  error: { message?: string | null } | null | undefined,
): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return msg.includes("video_url") || msg.includes("quoted_post_id");
}

export async function hydratePosts(
  supabase: SupabaseClient,
  rawItems: Array<{
    post: RawPostRow;
    feed_item_id: string;
    sort_time: string;
    reposted_by: Pick<Profile, "id" | "handle" | "display_name"> | null;
  }>,
  viewerId: string | null
): Promise<PostView[]> {
  if (!rawItems.length) return [];

  const postIds = Array.from(new Set(rawItems.map((item) => item.post.id)));

  const [
    likesRes,
    commentsRes,
    repostsRes,
    savedRes,
    pollsRes,
  ] = await Promise.all([
    supabase
      .from("post_likes")
      .select("post_id, user_id")
      .in("post_id", postIds),
    supabase
      .from("post_comments")
      .select("id, post_id")
      .in("post_id", postIds),
    supabase
      .from("post_reposts")
      .select("post_id, user_id")
      .in("post_id", postIds),
    viewerId
      ? supabase
          .from("saved_posts")
          .select("post_id")
          .eq("user_id", viewerId)
          .in("post_id", postIds)
      : Promise.resolve({ data: [] as Array<{ post_id: string }>, error: null }),
    supabase
      .from("polls")
      .select("id, post_id, expires_at")
      .in("post_id", postIds),
  ]);

  const likesByPost = new Map<string, { count: number; likedByMe: boolean }>();
  for (const row of likesRes.data ?? []) {
    const cur = likesByPost.get(row.post_id) ?? { count: 0, likedByMe: false };
    cur.count += 1;
    if (viewerId && row.user_id === viewerId) cur.likedByMe = true;
    likesByPost.set(row.post_id, cur);
  }

  const commentCountByPost = new Map<string, number>();
  for (const row of commentsRes.data ?? []) {
    commentCountByPost.set(
      row.post_id,
      (commentCountByPost.get(row.post_id) ?? 0) + 1
    );
  }

  const repostsByPost = new Map<
    string,
    { count: number; repostedByMe: boolean }
  >();
  for (const row of repostsRes.data ?? []) {
    const cur = repostsByPost.get(row.post_id) ?? {
      count: 0,
      repostedByMe: false,
    };
    cur.count += 1;
    if (viewerId && row.user_id === viewerId) cur.repostedByMe = true;
    repostsByPost.set(row.post_id, cur);
  }

  const savedSet = new Set<string>(
    (savedRes.data ?? []).map((row) => row.post_id)
  );

  const pollRows = pollsRes.data ?? [];
  const pollByPost = new Map<string, PollView>();

  if (pollRows.length > 0) {
    const pollIds = pollRows.map((p) => p.id);
    const [optionsRes, votesRes] = await Promise.all([
      supabase
        .from("poll_options")
        .select("id, poll_id, label, position")
        .in("poll_id", pollIds)
        .order("position", { ascending: true }),
      supabase
        .from("poll_votes")
        .select("poll_id, option_id, user_id")
        .in("poll_id", pollIds),
    ]);

    const votesByOption = new Map<string, number>();
    const totalVotesByPoll = new Map<string, number>();
    const myVoteByPoll = new Map<string, string>();

    for (const v of votesRes.data ?? []) {
      votesByOption.set(v.option_id, (votesByOption.get(v.option_id) ?? 0) + 1);
      totalVotesByPoll.set(
        v.poll_id,
        (totalVotesByPoll.get(v.poll_id) ?? 0) + 1
      );
      if (viewerId && v.user_id === viewerId) {
        myVoteByPoll.set(v.poll_id, v.option_id);
      }
    }

    const optionsByPoll = new Map<
      string,
      Array<{ id: string; label: string; position: number; votes_count: number }>
    >();

    for (const opt of optionsRes.data ?? []) {
      const list = optionsByPoll.get(opt.poll_id) ?? [];
      list.push({
        id: opt.id,
        label: opt.label,
        position: opt.position,
        votes_count: votesByOption.get(opt.id) ?? 0,
      });
      optionsByPoll.set(opt.poll_id, list);
    }

    for (const pl of pollRows) {
      pollByPost.set(pl.post_id, {
        id: pl.id,
        expires_at: pl.expires_at,
        options: optionsByPoll.get(pl.id) ?? [],
        total_votes: totalVotesByPoll.get(pl.id) ?? 0,
        user_voted_option_id: myVoteByPoll.get(pl.id) ?? null,
      });
    }
  }

  const extractedQuotes = rawItems.map((item) =>
    extractQuoteFromContent(
      item.post.content ?? "",
      item.post.quoted_post_id ?? null
    )
  );

  const quotedIds = Array.from(
    new Set(
      extractedQuotes
        .map((q) => q.quotedPostId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  const quotedById = new Map<string, QuotedPostView>();
  if (quotedIds.length > 0) {
    const quotedRes = await supabase
      .from("posts")
      .select(
        `
        id,
        author_id,
        content,
        image_urls,
        video_url,
        created_at,
        author:profiles!posts_author_id_fkey (
          id,
          handle,
          display_name,
          avatar_url
        )
      `,
      )
      .in("id", quotedIds);

    const rows = isMissingV2PostColumnError(quotedRes.error)
      ? (
          await supabase
            .from("posts")
            .select(
              `
              id,
              author_id,
              content,
              image_urls,
              created_at,
              author:profiles!posts_author_id_fkey (
                id,
                handle,
                display_name,
                avatar_url
              )
            `,
            )
            .in("id", quotedIds)
        ).data
      : quotedRes.data;

    for (const q of (rows ?? []) as unknown as Array<{
      id: string;
      author_id: string;
      content: string;
      image_urls: string[] | null;
      video_url?: string | null;
      created_at: string;
      author: QuotedPostView["author"] | null;
    }>) {
      if (!q.author) continue;
      const cleanedQuoted = extractQuoteFromContent(q.content ?? "");
      quotedById.set(q.id, {
        id: q.id,
        author_id: q.author_id,
        content: cleanedQuoted.cleanContent,
        image_urls: q.image_urls ?? [],
        video_url: q.video_url ?? null,
        created_at: q.created_at,
        author: q.author,
      });
    }
  }

  return rawItems
    .map((item, idx) => ({ item, quoteMeta: extractedQuotes[idx] }))
    .filter(({ item }) => item.post.author !== null)
    .map(({ item, quoteMeta }) => {
      const likeInfo = likesByPost.get(item.post.id) ?? {
        count: 0,
        likedByMe: false,
      };
      const repostInfo = repostsByPost.get(item.post.id) ?? {
        count: 0,
        repostedByMe: false,
      };
      const quotedId = quoteMeta.quotedPostId;
      return {
        id: item.post.id,
        feed_item_id: item.feed_item_id,
        author_id: item.post.author_id,
        content: quoteMeta.cleanContent,
        image_urls: item.post.image_urls ?? [],
        video_url: item.post.video_url ?? null,
        quoted_post_id: quotedId,
        quoted_post: quotedId ? (quotedById.get(quotedId) ?? null) : null,
        quote_stored_in_content: quoteMeta.usedContentToken,
        hashtags: item.post.hashtags ?? [],
        has_poll: item.post.has_poll,
        edited_at: item.post.edited_at,
        created_at: item.post.created_at,
        sort_time: item.sort_time,
        author: item.post.author!,
        likes_count: likeInfo.count,
        comments_count: commentCountByPost.get(item.post.id) ?? 0,
        reposts_count: repostInfo.count,
        liked_by_me: likeInfo.likedByMe,
        reposted_by_me: repostInfo.repostedByMe,
        saved_by_me: savedSet.has(item.post.id),
        reposted_by: item.reposted_by,
        poll: pollByPost.get(item.post.id) ?? null,
      };
    });
}

export const LEGACY_POST_SELECT = `
  id,
  author_id,
  content,
  image_urls,
  hashtags,
  has_poll,
  edited_at,
  created_at,
  author:profiles!posts_author_id_fkey (
    id,
    handle,
    display_name,
    avatar_url
  )
`;

export const POST_SELECT = `
  id,
  author_id,
  content,
  image_urls,
  video_url,
  quoted_post_id,
  hashtags,
  has_poll,
  edited_at,
  created_at,
  author:profiles!posts_author_id_fkey (
    id,
    handle,
    display_name,
    avatar_url
  )
`;

async function queryWithPostFallback<T>(
  run: (selectCols: string) => PromiseLike<{ data: T | null; error: { message?: string | null } | null }>,
): Promise<T | null> {
  const res = await run(POST_SELECT);
  if (isMissingV2PostColumnError(res.error)) {
    const legacy = await run(LEGACY_POST_SELECT);
    return legacy.data;
  }
  return res.data;
}

export async function fetchSinglePost(
  supabase: SupabaseClient,
  postId: string,
  viewerId: string | null,
): Promise<PostView | null> {
  const row = await queryWithPostFallback((cols) =>
    supabase.from("posts").select(cols).eq("id", postId).maybeSingle(),
  );
  if (!row) return null;
  const typed = row as unknown as RawPostRow;
  const hydrated = await hydratePosts(
    supabase,
    [
      {
        post: typed,
        feed_item_id: `single-${typed.id}`,
        sort_time: typed.created_at,
        reposted_by: null,
      },
    ],
    viewerId,
  );
  return hydrated[0] ?? null;
}

export async function fetchFeedPage(
  supabase: SupabaseClient,
  tab: FeedTab,
  viewerId: string | null,
  cursor: string | null = null
): Promise<{ items: PostView[]; nextCursor: string | null }> {
  if (tab === "following") {
    if (!viewerId) {
      return { items: [], nextCursor: null };
    }

    const { data: followsData } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", viewerId);

    const followedIds = [
      viewerId,
      ...(followsData ?? []).map((f) => f.following_id),
    ];

    const [postsData, repostsData] = await Promise.all([
      queryWithPostFallback((cols) => {
        let q = supabase
          .from("posts")
          .select(cols)
          .in("author_id", followedIds)
          .order("created_at", { ascending: false })
          .limit(PAGE_SIZE + 1);
        if (cursor) q = q.lt("created_at", cursor);
        return q;
      }),
      queryWithPostFallback((cols) => {
        let q = supabase
          .from("post_reposts")
          .select(
            `
            created_at,
            user_id,
            reposter:profiles!post_reposts_user_id_fkey (id, handle, display_name),
            post:posts!post_reposts_post_id_fkey (${cols})
          `,
          )
          .in("user_id", followedIds)
          .order("created_at", { ascending: false })
          .limit(PAGE_SIZE + 1);
        if (cursor) q = q.lt("created_at", cursor);
        return q;
      }),
    ]);

    const merged: Array<{
      post: RawPostRow;
      feed_item_id: string;
      sort_time: string;
      reposted_by: Pick<Profile, "id" | "handle" | "display_name"> | null;
    }> = [];

    for (const p of (postsData ?? []) as unknown as RawPostRow[]) {
      merged.push({
        post: p,
        feed_item_id: `post-${p.id}`,
        sort_time: p.created_at,
        reposted_by: null,
      });
    }

    for (const r of (repostsData ?? []) as unknown as Array<{
      created_at: string;
      user_id: string;
      reposter: Pick<Profile, "id" | "handle" | "display_name"> | null;
      post: RawPostRow | null;
    }>) {
      if (!r.post || !r.reposter) continue;
      merged.push({
        post: r.post,
        feed_item_id: `repost-${r.post.id}-${r.user_id}`,
        sort_time: r.created_at,
        reposted_by: r.reposter,
      });
    }

    merged.sort(
      (a, b) =>
        new Date(b.sort_time).getTime() - new Date(a.sort_time).getTime()
    );

    const hasMore = merged.length > PAGE_SIZE;
    const slice = merged.slice(0, PAGE_SIZE);
    const hydrated = await hydratePosts(supabase, slice, viewerId);
    const nextCursor =
      hasMore && slice.length > 0 ? slice[slice.length - 1].sort_time : null;

    return { items: hydrated, nextCursor };
  }

  if (tab === "forYou") {
    const offset = cursor ? Math.max(0, Number.parseInt(cursor, 10) || 0) : 0;
    const windowSize = 120;

    const data = await queryWithPostFallback((cols) =>
      supabase
        .from("posts")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(windowSize),
    );

    const rows = (data ?? []) as unknown as RawPostRow[];
    const hydrated = await hydratePosts(
      supabase,
      rows.map((p) => ({
        post: p,
        feed_item_id: `post-${p.id}`,
        sort_time: p.created_at,
        reposted_by: null,
      })),
      viewerId
    );

    hydrated.sort((a, b) => {
      const scoreDiff =
        computeForYouScore(
          b.likes_count,
          b.comments_count,
          b.reposts_count,
          b.created_at
        ) -
        computeForYouScore(
          a.likes_count,
          a.comments_count,
          a.reposts_count,
          a.created_at
        );
      if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });

    const pageSlice = hydrated.slice(offset, offset + PAGE_SIZE);
    const nextCursor =
      offset + PAGE_SIZE < hydrated.length ? String(offset + PAGE_SIZE) : null;

    return { items: pageSlice, nextCursor };
  }

  // latest
  const data = await queryWithPostFallback((cols) => {
    let query = supabase
      .from("posts")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (cursor) {
      query = query.lt("created_at", cursor);
    }
    return query;
  });
  const rows = (data ?? []) as unknown as RawPostRow[];
  const hasMore = rows.length > PAGE_SIZE;
  const slice = rows.slice(0, PAGE_SIZE);

  const hydrated = await hydratePosts(
    supabase,
    slice.map((p) => ({
      post: p,
      feed_item_id: `post-${p.id}`,
      sort_time: p.created_at,
      reposted_by: null,
    })),
    viewerId
  );

  const nextCursor =
    hasMore && slice.length > 0 ? slice[slice.length - 1].created_at : null;

  return { items: hydrated, nextCursor };
}

export async function fetchPostComments(
  supabase: SupabaseClient,
  postId: string
): Promise<CommentView[]> {
  const { data, error } = await supabase
    .from("post_comments")
    .select(
      `
      id,
      post_id,
      author_id,
      parent_id,
      content,
      created_at,
      author:profiles!post_comments_author_id_fkey (
        id,
        handle,
        display_name,
        avatar_url
      )
    `
    )
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error && error.message.includes("parent_id")) {
    const fallback = await supabase
      .from("post_comments")
      .select(
        `
        id,
        post_id,
        author_id,
        content,
        created_at,
        author:profiles!post_comments_author_id_fkey (
          id,
          handle,
          display_name,
          avatar_url
        )
      `
      )
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    return ((fallback.data ?? []) as unknown as Omit<CommentView, "parent_id">[])
      .filter((c) => c.author !== null)
      .map((c) => ({ ...c, parent_id: null }));
  }

  return ((data ?? []) as unknown as CommentView[])
    .filter((c) => c.author !== null)
    .map((c) => ({ ...c, parent_id: c.parent_id ?? null }));
}

export async function fetchSavedPosts(
  supabase: SupabaseClient,
  viewerId: string,
  cursor: string | null = null
): Promise<{ items: PostView[]; nextCursor: string | null }> {
  const data = await queryWithPostFallback((cols) => {
    let query = supabase
      .from("saved_posts")
      .select(
        `
        created_at,
        post:posts!saved_posts_post_id_fkey (${cols})
      `,
      )
      .eq("user_id", viewerId)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);

    if (cursor) {
      query = query.lt("created_at", cursor);
    }

    return query;
  });
  const rows = (data ?? []) as unknown as Array<{
    created_at: string;
    post: RawPostRow | null;
  }>;

  const valid = rows.filter((r) => r.post !== null);
  const hasMore = valid.length > PAGE_SIZE;
  const slice = valid.slice(0, PAGE_SIZE);

  const hydrated = await hydratePosts(
    supabase,
    slice.map((r) => ({
      post: r.post!,
      feed_item_id: `saved-${r.post!.id}`,
      sort_time: r.created_at,
      reposted_by: null,
    })),
    viewerId
  );

  const nextCursor =
    hasMore && slice.length > 0 ? slice[slice.length - 1].created_at : null;

  return { items: hydrated, nextCursor };
}

export async function fetchExploreData(
  supabase: SupabaseClient,
  viewerId: string | null,
  rawQuery: string,
  cursor: string | null = null
): Promise<{
  users: RecommendedProfile[];
  posts: PostView[];
  nextCursor: string | null;
}> {
  const q = rawQuery.trim();
  const cleanTag = q.startsWith("#") ? q.slice(1).toLowerCase() : "";

  let users: RecommendedProfile[] = [];
  if (q && !q.startsWith("#") && !cursor) {
    const pattern = `%${q.replace(/^@/, "")}%`;
    const { data: userRows } = await supabase
      .from("profiles")
      .select("id, handle, display_name, avatar_url, bio")
      .or(`handle.ilike.${pattern},display_name.ilike.${pattern}`)
      .limit(8);

    const ids = (userRows ?? []).map((u) => u.id);
    let myFollows = new Set<string>();
    if (viewerId && ids.length > 0) {
      const { data: followRows } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", viewerId)
        .in("following_id", ids);
      myFollows = new Set((followRows ?? []).map((f) => f.following_id));
    }

    users = (userRows ?? []).map((u) => ({
      id: u.id,
      handle: u.handle,
      display_name: u.display_name,
      avatar_url: u.avatar_url,
      bio: u.bio,
      followers_count: 0,
      is_following: myFollows.has(u.id),
    }));
  }

  const postRows = await queryWithPostFallback((cols) => {
    let postsQuery = supabase
      .from("posts")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);

    if (cursor) {
      postsQuery = postsQuery.lt("created_at", cursor);
    }

    if (cleanTag) {
      postsQuery = postsQuery.contains("hashtags", [cleanTag]);
    } else if (q) {
      const pattern = `%${q}%`;
      postsQuery = postsQuery.ilike("content", pattern);
    }

    return postsQuery;
  });
  const rows = (postRows ?? []) as unknown as RawPostRow[];
  const hasMore = rows.length > PAGE_SIZE;
  const slice = rows.slice(0, PAGE_SIZE);

  const hydrated = await hydratePosts(
    supabase,
    slice.map((p) => ({
      post: p,
      feed_item_id: `explore-${p.id}`,
      sort_time: p.created_at,
      reposted_by: null,
    })),
    viewerId
  );

  const nextCursor =
    hasMore && slice.length > 0 ? slice[slice.length - 1].created_at : null;

  return { users, posts: hydrated, nextCursor };
}

export async function fetchProfileBundle(
  supabase: SupabaseClient,
  handle: string,
  viewerId: string | null
): Promise<{
  profile: Profile | null;
  stats: ProfileStats;
  isFollowing: boolean;
  isBlocked: boolean;
  posts: PostView[];
  reposts: PostView[];
}> {
  const cleanHandle = handle.replace(/^@+/, "").toLowerCase();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("handle", cleanHandle)
    .maybeSingle();

  if (!profile) {
    return {
      profile: null,
      stats: {
        posts_count: 0,
        followers_count: 0,
        following_count: 0,
        likes_received_count: 0,
      },
      isFollowing: false,
      isBlocked: false,
      posts: [],
      reposts: [],
    };
  }

  const [statsRes, followRes, blockRes, postsData, repostsData] =
    await Promise.all([
      supabase.rpc("get_profile_stats", { target_user_id: profile.id }),
      viewerId && viewerId !== profile.id
        ? supabase
            .from("follows")
            .select("follower_id")
            .eq("follower_id", viewerId)
            .eq("following_id", profile.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      viewerId && viewerId !== profile.id
        ? supabase
            .from("blocks")
            .select("blocker_id")
            .eq("blocker_id", viewerId)
            .eq("blocked_id", profile.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      queryWithPostFallback((cols) =>
        supabase
          .from("posts")
          .select(cols)
          .eq("author_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(40),
      ),
      queryWithPostFallback((cols) =>
        supabase
          .from("post_reposts")
          .select(
            `
            created_at,
            post:posts!post_reposts_post_id_fkey (${cols})
          `,
          )
          .eq("user_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(40),
      ),
    ]);

  const rawStats = Array.isArray(statsRes.data)
    ? statsRes.data[0]
    : statsRes.data;

  const stats: ProfileStats = {
    posts_count: Number(rawStats?.posts_count ?? 0),
    followers_count: Number(rawStats?.followers_count ?? 0),
    following_count: Number(rawStats?.following_count ?? 0),
    likes_received_count: Number(rawStats?.likes_received_count ?? 0),
  };

  const posts = await hydratePosts(
    supabase,
    ((postsData ?? []) as unknown as RawPostRow[]).map((p) => ({
      post: p,
      feed_item_id: `profile-post-${p.id}`,
      sort_time: p.created_at,
      reposted_by: null,
    })),
    viewerId
  );

  const repostRows = (repostsData ?? []) as unknown as Array<{
    created_at: string;
    post: RawPostRow | null;
  }>;

  const reposts = await hydratePosts(
    supabase,
    repostRows
      .filter((r) => r.post !== null)
      .map((r) => ({
        post: r.post!,
        feed_item_id: `profile-repost-${r.post!.id}`,
        sort_time: r.created_at,
        reposted_by: {
          id: profile.id,
          handle: profile.handle,
          display_name: profile.display_name,
        },
      })),
    viewerId
  );

  return {
    profile: profile as Profile,
    stats,
    isFollowing: Boolean(followRes.data),
    isBlocked: Boolean(blockRes.data),
    posts,
    reposts,
  };
}

export async function fetchSidebarDiscovery(
  supabase: SupabaseClient
): Promise<{
  recommended: RecommendedProfile[];
  trending: TrendingTag[];
}> {
  const [recRes, tagRes] = await Promise.all([
    supabase.rpc("get_recommended_profiles", { limit_count: 3 }),
    supabase.rpc("get_trending_hashtags", { limit_count: 6 }),
  ]);

  return {
    recommended: (recRes.data ?? []) as RecommendedProfile[],
    trending: (tagRes.data ?? []) as TrendingTag[],
  };
}

export async function fetchNotifications(
  supabase: SupabaseClient,
  viewerId: string
): Promise<NotificationView[]> {
  const { data } = await supabase
    .from("notifications")
    .select(
      `
      id,
      recipient_id,
      actor_id,
      type,
      post_id,
      comment_id,
      read_at,
      created_at,
      actor:profiles!notifications_actor_id_fkey (
        id,
        handle,
        display_name,
        avatar_url
      ),
      post:posts!notifications_post_id_fkey (
        id,
        content
      )
    `
    )
    .eq("recipient_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(50);

  return ((data ?? []) as unknown as NotificationView[]).filter(
    (n) => n.actor !== null
  );
}

export async function fetchDrafts(
  supabase: SupabaseClient,
  viewerId: string
): Promise<DraftView[]> {
  const { data } = await supabase
    .from("drafts")
    .select("*")
    .eq("author_id", viewerId)
    .order("updated_at", { ascending: false });

  return (data ?? []) as DraftView[];
}
