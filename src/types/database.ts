export type FeedTab = "forYou" | "following" | "latest";

export type PollDuration = "24h" | "3d" | "7d" | "none";

export interface Profile {
  id: string;
  handle: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  needs_onboarding: boolean;
  created_at: string;
  updated_at: string;
}

export interface RecommendedProfile {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  followers_count: number;
  is_following?: boolean;
}

export interface TrendingTag {
  tag: string;
  post_count: number;
}

export interface PollOptionView {
  id: string;
  label: string;
  position: number;
  votes_count: number;
}

export interface PollView {
  id: string;
  expires_at: string | null;
  options: PollOptionView[];
  total_votes: number;
  user_voted_option_id: string | null;
}

export interface CommentView {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  author: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url">;
}

export interface QuotedPostView {
  id: string;
  author_id: string;
  content: string;
  image_urls: string[];
  video_url?: string | null;
  created_at: string;
  author: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url">;
}

export interface PostView {
  id: string;
  feed_item_id: string;
  author_id: string;
  content: string;
  image_urls: string[];
  video_url?: string | null;
  quoted_post_id?: string | null;
  quoted_post?: QuotedPostView | null;
  quote_stored_in_content?: boolean;
  hashtags: string[];
  has_poll: boolean;
  edited_at: string | null;
  created_at: string;
  sort_time: string;
  author: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url">;
  likes_count: number;
  comments_count: number;
  reposts_count: number;
  liked_by_me: boolean;
  reposted_by_me: boolean;
  saved_by_me: boolean;
  reposted_by: Pick<Profile, "id" | "handle" | "display_name"> | null;
  poll: PollView | null;
  comments_preview?: CommentView[];
}

export interface DraftView {
  id: string;
  author_id: string;
  content: string;
  image_urls: string[];
  poll_options: string[];
  poll_duration: PollDuration | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationView {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: "like" | "comment" | "reply" | "repost" | "quote" | "mention" | "follow";
  post_id: string | null;
  comment_id: string | null;
  read_at: string | null;
  created_at: string;
  actor: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url">;
  post?: { id: string; content: string } | null;
}

export interface DirectMessageView {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  media_url?: string | null;
  media_type?: "image" | "video" | null;
  read_at: string | null;
  created_at: string;
}

export interface ConversationPreview {
  partner: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url">;
  last_message: DirectMessageView;
  unread_count: number;
}

export interface ProfileStats {
  posts_count: number;
  followers_count: number;
  following_count: number;
  likes_received_count: number;
}
