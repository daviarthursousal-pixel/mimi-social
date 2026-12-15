"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_AVATAR_URL,
  extractHashtags,
  formatRelativeTime,
  MAX_POST_LENGTH,
  pollExpiryLabel,
} from "@/lib/format";
import { fetchPostComments } from "@/lib/feed-data";
import { buildQuoteFallbackContent } from "@/lib/quote-fallback";
import { downloadPostToDevice } from "@/lib/post-download";
import { useMimi } from "@/components/MimiContext";
import { MentionAutocomplete } from "@/components/MentionAutocomplete";
import { SharePostModal } from "@/components/SharePostModal";
import {
  BookmarkIcon,
  DownloadIcon,
  QuoteIcon,
  ShareIcon,
} from "@/components/MimiIcons";
import type { CommentView, PostView } from "@/types/database";

function renderFormattedText(content: string, linkify = true) {
  const parts = content.split(/(#[a-zA-Z0-9_À-ÿ]+|@[a-zA-Z0-9._]{2,24})/g);
  return parts.map((part, idx) => {
    if (part.startsWith("#") && part.length > 1) {
      return linkify ? (
        <Link
          key={idx}
          href={`/explorar?q=${encodeURIComponent(part)}`}
          className="hashtag"
        >
          {part}
        </Link>
      ) : (
        <span key={idx} className="hashtag">
          {part}
        </span>
      );
    }
    if (part.startsWith("@") && part.length > 2) {
      const handle = part.slice(1).toLowerCase();
      return linkify ? (
        <Link
          key={idx}
          href={`/u/${encodeURIComponent(handle)}`}
          className="mention"
        >
          {part}
        </Link>
      ) : (
        <span key={idx} className="mention">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function PostCard({
  post,
  onMutate,
  onRemoveFromView,
}: {
  post: PostView;
  onMutate?: (updated: PostView) => void;
  onRemoveFromView?: (postId: string, authorId?: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { profile, openAuthModal, showToast, openLightbox, setQuotingPost } = useMimi();

  const commentInputRef = useRef<HTMLInputElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [comments, setComments] = useState<CommentView[]>([]);
  const [commentText, setCommentText] = useState("");
  const [commentCursor, setCommentCursor] = useState<number | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);
  const [replyingTo, setReplyingTo] = useState<CommentView | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyCursor, setReplyCursor] = useState<number | null>(null);
  const [replyBusy, setReplyBusy] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isOwner = profile?.id === post.author_id;

  function handleQuotePost() {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    setQuotingPost(post);
    const inputEl = document.getElementById("postInput");
    if (inputEl) {
      inputEl.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => (inputEl as HTMLTextAreaElement).focus(), 160);
    } else {
      router.push(`/?quote=${encodeURIComponent(post.id)}`);
    }
  }

  async function handleQuickDownload() {
    setDownloading(true);
    try {
      const kind = await downloadPostToDevice(post);
      showToast(
        kind === "media"
          ? "Mídia salva no seu dispositivo"
          : "Cartão do post salvo no seu dispositivo",
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao baixar post.");
    } finally {
      setDownloading(false);
    }
  }

  async function handleLike() {
    if (!profile) {
      openAuthModal("login");
      return;
    }

    const nextLiked = !post.liked_by_me;
    const nextCount = Math.max(0, post.likes_count + (nextLiked ? 1 : -1));
    onMutate?.({ ...post, liked_by_me: nextLiked, likes_count: nextCount });

    if (nextLiked) {
      const { error } = await supabase
        .from("post_likes")
        .insert({ post_id: post.id, user_id: profile.id });
      if (error) {
        onMutate?.(post);
        showToast("Não foi possível curtir agora.");
      }
    } else {
      const { error } = await supabase
        .from("post_likes")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", profile.id);
      if (error) {
        onMutate?.(post);
      }
    }
  }

  async function handleRepost() {
    if (!profile) {
      openAuthModal("login");
      return;
    }

    const nextReposted = !post.reposted_by_me;
    const nextCount = Math.max(
      0,
      post.reposts_count + (nextReposted ? 1 : -1)
    );
    onMutate?.({
      ...post,
      reposted_by_me: nextReposted,
      reposts_count: nextCount,
    });

    if (nextReposted) {
      const { error } = await supabase
        .from("post_reposts")
        .insert({ post_id: post.id, user_id: profile.id });
      if (error) {
        onMutate?.(post);
        showToast("Não foi possível repostar agora.");
      } else {
        showToast("Repostado no seu blog ↻");
      }
    } else {
      const { error } = await supabase
        .from("post_reposts")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", profile.id);
      if (error) {
        onMutate?.(post);
      } else {
        showToast("Repost removido");
      }
    }
  }

  async function handleSave() {
    if (!profile) {
      openAuthModal("login");
      return;
    }

    const nextSaved = !post.saved_by_me;
    onMutate?.({ ...post, saved_by_me: nextSaved });
    setMenuOpen(false);

    if (nextSaved) {
      const { error } = await supabase
        .from("saved_posts")
        .insert({ post_id: post.id, user_id: profile.id });
      if (error) {
        onMutate?.(post);
      } else {
        showToast("Guardado nos seus salvos ♡");
      }
    } else {
      const { error } = await supabase
        .from("saved_posts")
        .delete()
        .eq("post_id", post.id)
        .eq("user_id", profile.id);
      if (error) {
        onMutate?.(post);
      } else {
        showToast("Removido dos salvos");
      }
    }
  }

  async function toggleComments() {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && !commentsLoaded) {
      const list = await fetchPostComments(supabase, post.id);
      setComments(list);
      setCommentsLoaded(true);
    }
  }

  async function insertComment(content: string, parentId: string | null) {
    if (!profile) return null;

    const payload: {
      post_id: string;
      author_id: string;
      content: string;
      parent_id?: string | null;
    } = {
      post_id: post.id,
      author_id: profile.id,
      content,
    };

    if (parentId) {
      payload.parent_id = parentId;
    }

    const selectCols = parentId
      ? "id, post_id, author_id, parent_id, content, created_at"
      : "id, post_id, author_id, content, created_at";

    const { data, error } = await supabase
      .from("post_comments")
      .insert(payload)
      .select(selectCols)
      .single();

    if (error || !data) {
      if (parentId && error?.message.includes("parent_id")) {
        showToast(
          "Execute a migração 0003_replies_and_dm.sql no Supabase para habilitar respostas."
        );
      } else {
        showToast("Não foi possível comentar agora.");
      }
      return null;
    }

    const row = data as unknown as {
      id: string;
      post_id: string;
      author_id: string;
      parent_id?: string | null;
      content: string;
      created_at: string;
    };

    const newComment: CommentView = {
      id: row.id,
      post_id: row.post_id,
      author_id: row.author_id,
      parent_id: row.parent_id ?? parentId,
      content: row.content,
      created_at: row.created_at,
      author: {
        id: profile.id,
        handle: profile.handle,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
      },
    };
    return newComment;
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) {
      openAuthModal("login");
      return;
    }
    const trimmed = commentText.trim();
    if (!trimmed || commentBusy) return;

    setCommentBusy(true);
    const created = await insertComment(trimmed, null);
    setCommentBusy(false);

    if (!created) return;

    setComments((prev) => [...prev, created]);
    setCommentText("");
    onMutate?.({ ...post, comments_count: post.comments_count + 1 });
  }

  async function handleAddReply(e: React.FormEvent, targetComment: CommentView) {
    e.preventDefault();
    if (!profile) {
      openAuthModal("login");
      return;
    }
    const trimmed = replyText.trim();
    if (!trimmed || replyBusy) return;

    setReplyBusy(true);
    const created = await insertComment(trimmed, targetComment.id);
    setReplyBusy(false);

    if (!created) return;

    setComments((prev) => [...prev, created]);
    setReplyText("");
    setReplyingTo(null);
    onMutate?.({ ...post, comments_count: post.comments_count + 1 });
  }

  async function handleDeleteComment(commentId: string) {
    if (!profile) return;
    const { error } = await supabase
      .from("post_comments")
      .delete()
      .eq("id", commentId);
    if (error) {
      showToast("Erro ao excluir comentário.");
      return;
    }

    const idsToRemove = new Set<string>([commentId]);
    let added = true;
    while (added) {
      added = false;
      for (const item of comments) {
        if (
          item.parent_id &&
          idsToRemove.has(item.parent_id) &&
          !idsToRemove.has(item.id)
        ) {
          idsToRemove.add(item.id);
          added = true;
        }
      }
    }

    if (replyingTo && idsToRemove.has(replyingTo.id)) {
      setReplyingTo(null);
      setReplyText("");
    }

    setComments((prev) => prev.filter((c) => !idsToRemove.has(c.id)));
    onMutate?.({
      ...post,
      comments_count: Math.max(0, post.comments_count - idsToRemove.size),
    });
  }

  async function handleVote(optionId: string) {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    if (!post.poll || post.poll.user_voted_option_id) return;

    const expiry = pollExpiryLabel(post.poll.expires_at);
    if (expiry.expired) {
      showToast("Esta enquete já encerrou.");
      return;
    }

    const { error } = await supabase.from("poll_votes").insert({
      poll_id: post.poll.id,
      option_id: optionId,
      user_id: profile.id,
    });

    if (error) {
      showToast(error.message || "Não foi possível votar.");
      return;
    }

    onMutate?.({
      ...post,
      poll: {
        ...post.poll,
        total_votes: post.poll.total_votes + 1,
        user_voted_option_id: optionId,
        options: post.poll.options.map((opt) =>
          opt.id === optionId
            ? { ...opt, votes_count: opt.votes_count + 1 }
            : opt
        ),
      },
    });
    showToast("Voto registrado!");
  }

  async function handleSaveEdit() {
    if (!profile || !isOwner) return;
    const trimmed = editText.trim();
    const hasQuoted = Boolean(post.quoted_post_id || post.quoted_post);
    if (!trimmed && post.image_urls.length === 0 && !post.has_poll && !hasQuoted) {
      showToast("O post não pode ficar vazio.");
      return;
    }

    const hashtags = extractHashtags(trimmed);
    const editedAt = new Date().toISOString();
    const persistedContent =
      post.quote_stored_in_content && post.quoted_post_id
        ? buildQuoteFallbackContent(trimmed, post.quoted_post_id)
        : trimmed;

    const { error } = await supabase
      .from("posts")
      .update({
        content: persistedContent,
        hashtags,
        edited_at: editedAt,
      })
      .eq("id", post.id)
      .eq("author_id", profile.id);

    if (error) {
      showToast("Erro ao atualizar post.");
      return;
    }

    onMutate?.({
      ...post,
      content: trimmed,
      hashtags,
      edited_at: editedAt,
    });
    setEditing(false);
    showToast("Post atualizado");
  }

  async function handleConfirmDelete() {
    if (!profile || !isOwner) return;
    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("author_id", profile.id);

    if (error) {
      showToast("Não foi possível excluir o post.");
      return;
    }

    setConfirmDeleteOpen(false);
    showToast("Post excluído.");
    onRemoveFromView?.(post.id);
  }

  async function handleBlockUser() {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    setMenuOpen(false);
    const { error } = await supabase.from("blocks").insert({
      blocker_id: profile.id,
      blocked_id: post.author_id,
    });
    if (error) {
      showToast("Não foi possível bloquear este usuário.");
      return;
    }
    showToast(`@${post.author.handle} bloqueado.`);
    onRemoveFromView?.(post.id, post.author_id);
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) {
      openAuthModal("login");
      return;
    }
    const reason = reportReason.trim();
    if (reason.length < 3) {
      showToast("Descreva brevemente o motivo da denúncia.");
      return;
    }
    const { error } = await supabase.from("reports").insert({
      reporter_id: profile.id,
      post_id: post.id,
      reason,
    });
    if (error) {
      showToast("Erro ao enviar denúncia.");
      return;
    }
    setReportOpen(false);
    setReportReason("");
    showToast("Denúncia recebida. Obrigada por cuidar da comunidade");
  }

  const pollMeta = post.poll ? pollExpiryLabel(post.poll.expires_at) : null;
  const showPollResults = Boolean(
    post.poll && (post.poll.user_voted_option_id || pollMeta?.expired)
  );

  return (
    <div className="card-slot">
      <article className="card post spatial-card" data-post={post.id}>
        {post.reposted_by && (
          <div className="repost-note">
            ↻{" "}
            <Link href={`/u/${post.reposted_by.handle}`}>
              {post.reposted_by.display_name}
            </Link>{" "}
            repostou
          </div>
        )}

        <div className="post-head">
          <Link href={`/u/${post.author.handle}`}>
            <img
              className="avatar"
              src={post.author.avatar_url || DEFAULT_AVATAR_URL}
              alt={post.author.display_name}
            />
          </Link>

          <div className="post-meta">
            <Link href={`/u/${post.author.handle}`}>
              <strong>{post.author.display_name}</strong>
              <span className="handle">@{post.author.handle}</span>
            </Link>
            <time dateTime={post.created_at}>
              {formatRelativeTime(post.created_at)}
              {post.edited_at ? " · (editado)" : ""}
            </time>
          </div>

          <div className="post-menu-wrap">
            <button
              type="button"
              className="more"
              aria-label="Opções do post"
              onClick={() => setMenuOpen((v) => !v)}
            >
              ···
            </button>
            {menuOpen && (
              <div className="post-dropdown">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handleQuotePost();
                  }}
                >
                  Citar no meu perfil
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShareOpen(true);
                  }}
                >
                  Compartilhar post
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleQuickDownload();
                  }}
                >
                  Baixar no dispositivo
                </button>
                <button type="button" onClick={() => void handleSave()}>
                  {post.saved_by_me ? "♥ Remover dos salvos" : "♧ Salvar post"}
                </button>
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditText(post.content);
                        setEditing(true);
                        setMenuOpen(false);
                      }}
                    >
                      ✎ Editar texto
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        setConfirmDeleteOpen(true);
                        setMenuOpen(false);
                      }}
                    >
                      ✕ Excluir post
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!profile) {
                          openAuthModal("login");
                          return;
                        }
                        setReportOpen(true);
                        setMenuOpen(false);
                      }}
                    >
                      ⚑ Denunciar post
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => void handleBlockUser()}
                    >
                      ⊘ Bloquear @{post.author.handle}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {editing ? (
          <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              maxLength={MAX_POST_LENGTH}
              style={{
                width: "100%",
                minHeight: 74,
                borderRadius: 12,
                border: "1px solid var(--line)",
                padding: 10,
                background: "rgba(255,255,255,0.9)",
              }}
            />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="soft-btn"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void handleSaveEdit()}
              >
                Salvar
              </button>
            </div>
          </div>
        ) : (
          post.content && (
            <div className="post-text">{renderFormattedText(post.content)}</div>
          )
        )}

        {post.image_urls.length > 0 && (
          <div className="post-media">
            <div
              className={`media-grid grid-${Math.min(
                4,
                post.image_urls.length
              )}`}
            >
              {post.image_urls.slice(0, 4).map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  className="media-cell"
                  onClick={() => openLightbox(url)}
                  aria-label={`Ampliar imagem ${idx + 1}`}
                >
                  <img
                    className="post-image"
                    src={url}
                    alt={`Imagem ${idx + 1} do post`}
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {post.video_url && (
          <div className="post-media">
            <video
              className="post-video"
              src={post.video_url}
              controls
              playsInline
              preload="metadata"
            />
          </div>
        )}

        {post.quoted_post && (
          <Link
            href={`/p/${post.quoted_post.id}`}
            className="quoted-post-card"
          >
            <div className="quoted-post-author">
              <img
                className="avatar-xs"
                src={post.quoted_post.author.avatar_url || DEFAULT_AVATAR_URL}
                alt={post.quoted_post.author.display_name}
              />
              <strong>{post.quoted_post.author.display_name}</strong>
              <span>@{post.quoted_post.author.handle}</span>
              <time dateTime={post.quoted_post.created_at}>
                · {formatRelativeTime(post.quoted_post.created_at)}
              </time>
            </div>
            {post.quoted_post.content && (
              <p className="quoted-post-body">
                {renderFormattedText(post.quoted_post.content, false)}
              </p>
            )}
            {post.quoted_post.image_urls.length > 0 && (
              <div className="quoted-post-media-row">
                {post.quoted_post.image_urls.slice(0, 2).map((url, idx) => (
                  <img key={idx} src={url} alt="" className="quoted-post-thumb" />
                ))}
              </div>
            )}
            {post.quoted_post.video_url && (
              <span className="quoted-post-video-tag">Post com vídeo</span>
            )}
          </Link>
        )}

        {post.poll && (
          <div className="poll-card">
            {post.poll.options.map((opt) => {
              const pct =
                post.poll && post.poll.total_votes > 0
                  ? Math.round((opt.votes_count / post.poll.total_votes) * 100)
                  : 0;
              const selected = post.poll?.user_voted_option_id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={showPollResults}
                  className={`poll-option ${selected ? "selected" : ""}`}
                  onClick={() => void handleVote(opt.id)}
                >
                  {showPollResults && (
                    <div
                      className="poll-option-bar"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <span>
                    {selected ? "✓ " : ""}
                    {opt.label}
                  </span>
                  {showPollResults && <span>{pct}%</span>}
                </button>
              );
            })}
            <div className="poll-meta">
              <span>
                {post.poll.total_votes}{" "}
                {post.poll.total_votes === 1 ? "voto" : "votos"}
              </span>
              <span>{pollMeta?.text}</span>
            </div>
          </div>
        )}

        <div className="post-actions">
          <button
            type="button"
            className={`action ${post.liked_by_me ? "liked" : ""}`}
            onClick={() => void handleLike()}
            aria-label="Curtir"
          >
            {post.liked_by_me ? "♥" : "♡"} {post.likes_count}
          </button>

          <button
            type="button"
            className="action"
            onClick={() => void toggleComments()}
            aria-label="Comentários"
          >
            ☏ {post.comments_count} <span className="action-label">comentários</span>
          </button>

          <button
            type="button"
            className={`action ${post.reposted_by_me ? "liked" : ""}`}
            onClick={() => void handleRepost()}
            aria-label="Repostar"
          >
            ↻ {post.reposts_count} <span className="action-label">reposts</span>
          </button>

          <button
            type="button"
            className="action inline-icon-text"
            onClick={handleQuotePost}
            title="Citar este post no seu perfil"
            aria-label="Citar post"
          >
            <QuoteIcon size={14} /> <span className="action-label">Citar</span>
          </button>

          <button
            type="button"
            className={`action inline-icon-text ${post.saved_by_me ? "liked" : ""}`}
            onClick={() => void handleSave()}
            aria-label={post.saved_by_me ? "Remover dos salvos" : "Salvar post"}
            title={post.saved_by_me ? "Remover dos salvos" : "Salvar post"}
          >
            <BookmarkIcon size={14} filled={post.saved_by_me} />{" "}
            <span className="action-label">
              {post.saved_by_me ? "Salvo" : "Salvar"}
            </span>
          </button>

          <button
            type="button"
            className="action inline-icon-text"
            onClick={() => setShareOpen(true)}
            title="Enviar na DM ou em outros aplicativos"
            aria-label="Compartilhar post"
          >
            <ShareIcon size={14} />{" "}
            <span className="action-label">Compartilhar</span>
          </button>

          <button
            type="button"
            className="action inline-icon-text action-download"
            disabled={downloading}
            onClick={() => void handleQuickDownload()}
            title="Baixar post no dispositivo"
            aria-label="Baixar post"
          >
            <DownloadIcon size={14} />{" "}
            <span className="action-label">
              {downloading ? "..." : "Baixar"}
            </span>
          </button>
        </div>

        {commentsOpen && (
          <>
            <form className="comment-box" onSubmit={handleAddComment}>
              <div className="mention-input-host">
                <input
                  ref={commentInputRef}
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    setCommentCursor(e.target.selectionStart);
                  }}
                  onClick={(e) => setCommentCursor((e.target as HTMLInputElement).selectionStart)}
                  onKeyUp={(e) => setCommentCursor((e.target as HTMLInputElement).selectionStart)}
                  maxLength={400}
                  placeholder="Escreva um comentário fofo... (@ para marcar)"
                />
                <MentionAutocomplete
                  value={commentText}
                  cursorPos={commentCursor}
                  viewerId={profile?.id}
                  onSelect={(nextValue, nextCursor) => {
                    const clipped = nextValue.slice(0, 400);
                    setCommentText(clipped);
                    const pos = Math.min(nextCursor, clipped.length);
                    setCommentCursor(pos);
                    setTimeout(() => {
                      const el = commentInputRef.current;
                      if (el) {
                        el.focus();
                        el.setSelectionRange(pos, pos);
                      }
                    }, 0);
                  }}
                />
              </div>
              <button
                type="submit"
                className="soft-btn"
                style={{ padding: "6px 12px", fontSize: 12 }}
                disabled={commentBusy}
              >
                Enviar
              </button>
            </form>

            {comments.length > 0 && (() => {
              const byId = new Map(comments.map((item) => [item.id, item]));
              const childrenByParent = new Map<string, CommentView[]>();
              const rootComments: CommentView[] = [];

              for (const item of comments) {
                if (item.parent_id && byId.has(item.parent_id)) {
                  const list = childrenByParent.get(item.parent_id) ?? [];
                  list.push(item);
                  childrenByParent.set(item.parent_id, list);
                } else {
                  rootComments.push(item);
                }
              }

              const renderCommentThread = (
                c: CommentView,
                depth: number,
                parentAuthorHandle?: string
              ): React.ReactNode => {
                const canDelete =
                  profile?.id === c.author_id ||
                  profile?.id === post.author_id;
                const replies = childrenByParent.get(c.id) ?? [];
                const isReplyingHere = replyingTo?.id === c.id;

                return (
                  <div key={c.id} className={depth > 0 ? "comment-thread-child" : ""}>
                    <div className="comment-item">
                      <Link href={`/u/${c.author.handle}`}>
                        <img
                          className="avatar"
                          src={c.author.avatar_url || DEFAULT_AVATAR_URL}
                          alt={c.author.display_name}
                        />
                      </Link>
                      <div className="comment-body">
                        <div className="comment-head">
                          <Link href={`/u/${c.author.handle}`}>
                            <strong>{c.author.display_name}</strong> @
                            {c.author.handle}
                          </Link>
                          <span>· {formatRelativeTime(c.created_at)}</span>
                        </div>
                        {depth > 1 && parentAuthorHandle && (
                          <div className="comment-reply-context">
                            Em resposta a @{parentAuthorHandle}
                          </div>
                        )}
                        <div style={{ marginTop: 2 }}>{renderFormattedText(c.content)}</div>
                        <div className="comment-actions-row">
                          <button
                            type="button"
                            className="comment-reply-btn"
                            onClick={() => {
                              if (!profile) {
                                openAuthModal("login");
                                return;
                              }
                              if (isReplyingHere) {
                                setReplyingTo(null);
                                setReplyText("");
                              } else {
                                setReplyingTo(c);
                                setReplyText("");
                              }
                            }}
                          >
                            {isReplyingHere ? "Cancelar" : "↩ Responder"}
                          </button>
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          className="comment-delete"
                          aria-label="Excluir comentário"
                          onClick={() => void handleDeleteComment(c.id)}
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {isReplyingHere && (
                      <form
                        className="comment-reply-form"
                        onSubmit={(e) => void handleAddReply(e, c)}
                      >
                        <div className="mention-input-host">
                          <input
                            ref={replyInputRef}
                            value={replyText}
                            onChange={(e) => {
                              setReplyText(e.target.value);
                              setReplyCursor(e.target.selectionStart);
                            }}
                            onClick={(e) => setReplyCursor((e.target as HTMLInputElement).selectionStart)}
                            onKeyUp={(e) => setReplyCursor((e.target as HTMLInputElement).selectionStart)}
                            maxLength={400}
                            autoFocus
                            placeholder={`Responder para @${c.author.handle}...`}
                          />
                          <MentionAutocomplete
                            value={replyText}
                            cursorPos={replyCursor}
                            viewerId={profile?.id}
                            onSelect={(nextValue, nextCursor) => {
                              const clipped = nextValue.slice(0, 400);
                              setReplyText(clipped);
                              const pos = Math.min(nextCursor, clipped.length);
                              setReplyCursor(pos);
                              setTimeout(() => {
                                const el = replyInputRef.current;
                                if (el) {
                                  el.focus();
                                  el.setSelectionRange(pos, pos);
                                }
                              }, 0);
                            }}
                          />
                        </div>
                        <button
                          type="submit"
                          className="soft-btn"
                          style={{ padding: "5px 11px", fontSize: 11 }}
                          disabled={replyBusy}
                        >
                          Responder
                        </button>
                      </form>
                    )}

                    {replies.length > 0 && (
                      <div
                        className={
                          depth === 0 ? "comment-replies" : "comment-replies-flat"
                        }
                      >
                        {replies.map((child) =>
                          renderCommentThread(child, depth + 1, c.author.handle)
                        )}
                      </div>
                    )}
                  </div>
                );
              };

              return (
                <div className="comment-list">
                  {rootComments.map((root) => renderCommentThread(root, 0))}
                </div>
              );
            })()}
          </>
        )}
      </article>

      {confirmDeleteOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteOpen(false);
          }}
        >
          <div className="modal">
            <h2>Excluir post?</h2>
            <p>
              Esta ação não pode ser desfeita. Curtidas, comentários e enquetes
              deste post também serão removidos.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="soft-btn"
                onClick={() => setConfirmDeleteOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void handleConfirmDelete()}
              >
                Excluir post
              </button>
            </div>
          </div>
        </div>
      )}

      {reportOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReportOpen(false);
          }}
        >
          <div className="modal">
            <h2>Denunciar post ⚑</h2>
            <p>Conte rapidamente por que este conteúdo viola as diretrizes.</p>
            <form onSubmit={handleSubmitReport}>
              <label htmlFor={`report-${post.id}`}>Motivo</label>
              <textarea
                id={`report-${post.id}`}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                maxLength={300}
                placeholder="Ex.: spam, assédio ou conteúdo impróprio"
              />
              <div className="modal-buttons">
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => setReportOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="primary-btn">
                  Enviar denúncia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {shareOpen && (
        <SharePostModal post={post} onClose={() => setShareOpen(false)} />
      )}
    </div>
  );
}
