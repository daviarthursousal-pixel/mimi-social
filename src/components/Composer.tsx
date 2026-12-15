"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  computePollExpiresAt,
  DEFAULT_AVATAR_URL,
  extractHashtags,
  MAX_POST_IMAGES,
  MAX_POST_LENGTH,
  validateImageFile,
  validateVideoFile,
} from "@/lib/format";
import { uploadMediaFile, uploadPostVideoFile } from "@/lib/storage";
import {
  fetchSinglePost,
  isMissingV2PostColumnError,
} from "@/lib/feed-data";
import { buildQuoteFallbackContent } from "@/lib/quote-fallback";
import { useMimi } from "@/components/MimiContext";
import { EmojiKaomojiPicker } from "@/components/EmojiKaomojiPicker";
import { MentionAutocomplete } from "@/components/MentionAutocomplete";
import {
  FlowerIcon,
  ImageIcon,
  PencilIcon,
  SmileIcon,
  SparkleIcon,
  VideoIcon,
} from "@/components/MimiIcons";
import type { PollDuration } from "@/types/database";

interface PendingImage {
  id: string;
  previewUrl: string;
  file?: File;
  uploadedUrl?: string;
}

export function Composer({ onPublished }: { onPublished: () => Promise<void> }) {
  const supabase = useMemo(() => createClient(), []);
  const {
    profile,
    openAuthModal,
    showToast,
    pendingDraft,
    setPendingDraft,
    quotingPost,
    setQuotingPost,
  } = useMimi();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const quotingPostRef = useRef(quotingPost);
  quotingPostRef.current = quotingPost;

  const [text, setText] = useState("");
  const [cursorPos, setCursorPos] = useState<number | null>(null);
  const [images, setImages] = useState<PendingImage[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollDuration, setPollDuration] = useState<PollDuration>("24h");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const hasCompose = url.searchParams.get("compose") === "1";
    const quoteId = url.searchParams.get("quote");
    if (!hasCompose && !quoteId) return;

    if (hasCompose) url.searchParams.delete("compose");
    if (quoteId) url.searchParams.delete("quote");
    const nextSearch = url.searchParams.toString();
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash}`
    );

    if (hasCompose) {
      setTimeout(() => textareaRef.current?.focus(), 120);
    }

    if (quoteId && !quotingPostRef.current) {
      let active = true;
      fetchSinglePost(supabase, quoteId, profile?.id ?? null)
        .then((post) => {
          if (active && post) {
            setQuotingPost(post);
            setTimeout(() => textareaRef.current?.focus(), 140);
          }
        })
        .catch(() => {
          // Ignora falha ao carregar o post citado para manter o composer utilizável
        });
      return () => {
        active = false;
      };
    }
  }, [profile?.id, setQuotingPost, supabase]);

  useEffect(() => {
    if (quotingPost) {
      setTimeout(() => textareaRef.current?.focus(), 80);
    }
  }, [quotingPost]);

  useEffect(() => {
    if (!emojiOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        emojiWrapRef.current &&
        !emojiWrapRef.current.contains(e.target as Node)
      ) {
        setEmojiOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [emojiOpen]);

  // Hydrate composer if user clicked "Continuar" on a draft
  useEffect(() => {
    if (!pendingDraft) return;
    setActiveDraftId(pendingDraft.id);
    setText(pendingDraft.content || "");
    setImages(
      (pendingDraft.image_urls ?? []).map((url, idx) => ({
        id: `draft-${idx}-${Date.now()}`,
        previewUrl: url,
        uploadedUrl: url,
      }))
    );
    if ((pendingDraft.poll_options ?? []).length >= 2) {
      setPollOpen(true);
      setPollOptions(pendingDraft.poll_options);
      setPollDuration(pendingDraft.poll_duration ?? "24h");
    } else {
      setPollOpen(false);
      setPollOptions(["", ""]);
      setPollDuration("24h");
    }
    setPendingDraft(null);
    setTimeout(() => textareaRef.current?.focus(), 100);
  }, [pendingDraft, setPendingDraft]);

  function clearComposer() {
    images.forEach((img) => {
      if (img.file) URL.revokeObjectURL(img.previewUrl);
    });
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setText("");
    setCursorPos(null);
    setImages([]);
    setVideoFile(null);
    setVideoPreviewUrl(null);
    setQuotingPost(null);
    setPollOpen(false);
    setPollOptions(["", ""]);
    setPollDuration("24h");
    setEmojiOpen(false);
    setActiveDraftId(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  function handleSelectImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    if (pollOpen) {
      showToast("Remova a enquete para anexar fotos");
      e.target.value = "";
      return;
    }
    if (videoFile) {
      showToast("Remova o vídeo para anexar fotos");
      e.target.value = "";
      return;
    }

    const remaining = MAX_POST_IMAGES - images.length;
    if (remaining <= 0) {
      showToast(`Você pode anexar até ${MAX_POST_IMAGES} imagens por post.`);
      e.target.value = "";
      return;
    }

    const chosen = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Limite de ${MAX_POST_IMAGES} imagens — selecionamos as ${remaining} primeiras.`);
    }

    const validItems: PendingImage[] = [];
    for (const file of chosen) {
      const err = validateImageFile(file);
      if (err) {
        showToast(err);
        continue;
      }
      validItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        previewUrl: URL.createObjectURL(file),
        file,
      });
    }

    if (validItems.length > 0) {
      setImages((prev) => [...prev, ...validItems]);
    }
    e.target.value = "";
  }

  function removeImage(id: string) {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.file) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  }

  function handleSelectVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (pollOpen) {
      showToast("Remova a enquete para anexar um vídeo");
      return;
    }
    if (images.length > 0) {
      showToast("Remova as fotos para anexar um vídeo");
      return;
    }

    const err = validateVideoFile(file);
    if (err) {
      showToast(err);
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
  }

  function removeVideo() {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(null);
    setVideoPreviewUrl(null);
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  function togglePoll() {
    if (!pollOpen && (images.length > 0 || videoFile)) {
      showToast("Cada post aceita fotos, vídeo ou uma enquete");
      return;
    }
    setPollOpen((v) => !v);
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => (prev + emoji).slice(0, MAX_POST_LENGTH));
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + emoji + text.slice(end)).slice(
      0,
      MAX_POST_LENGTH
    );
    setText(next);
    setTimeout(() => {
      el.focus();
      const pos = Math.min(start + emoji.length, next.length);
      el.setSelectionRange(pos, pos);
    }, 0);
  }

  async function resolveImageUrls(userId: string): Promise<string[]> {
    const urls: string[] = [];
    for (const item of images) {
      if (item.uploadedUrl) {
        urls.push(item.uploadedUrl);
      } else if (item.file) {
        const url = await uploadMediaFile(supabase, userId, "posts", item.file);
        urls.push(url);
      }
    }
    return urls;
  }

  async function handleSaveDraft() {
    if (!profile) {
      openAuthModal("login");
      return;
    }

    const trimmed = text.trim();
    const cleanedPoll = pollOpen
      ? pollOptions.map((o) => o.trim()).filter(Boolean)
      : [];

    if (!trimmed && images.length === 0 && cleanedPoll.length === 0) {
      showToast("Escreva algo antes de salvar o rascunho");
      return;
    }

    setBusy(true);
    try {
      const imageUrls = await resolveImageUrls(profile.id);
      const payload = {
        author_id: profile.id,
        content: trimmed,
        image_urls: imageUrls,
        poll_options: cleanedPoll,
        poll_duration: pollOpen ? pollDuration : null,
      };

      if (activeDraftId) {
        const { error } = await supabase
          .from("drafts")
          .update(payload)
          .eq("id", activeDraftId)
          .eq("author_id", profile.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("drafts").insert(payload);
        if (error) throw error;
      }

      clearComposer();
      showToast("Rascunho salvo com carinho");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Erro ao salvar rascunho."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!profile) {
      openAuthModal("login");
      return;
    }

    const trimmed = text.trim();
    const cleanedPoll = pollOpen
      ? pollOptions.map((o) => o.trim()).filter(Boolean)
      : [];

    if (pollOpen) {
      if (cleanedPoll.length < 2) {
        showToast("Adicione pelo menos 2 opções na enquete ▤");
        return;
      }
      if (cleanedPoll.some((o) => o.length > 60)) {
        showToast("Cada opção da enquete pode ter até 60 caracteres.");
        return;
      }
    }

    if (!trimmed && images.length === 0 && !videoFile && !pollOpen && !quotingPost) {
      showToast("Escreva algo, escolha foto/vídeo, cite um post ou crie uma enquete");
      return;
    }

    setBusy(true);
    try {
      const imageUrls = await resolveImageUrls(profile.id);
      const uploadedVideoUrl = videoFile
        ? await uploadPostVideoFile(supabase, profile.id, videoFile)
        : null;
      const hashtags = extractHashtags(trimmed);

      const insertPayload: Record<string, unknown> = {
        author_id: profile.id,
        content: trimmed,
        image_urls: imageUrls,
        hashtags,
        has_poll: pollOpen,
      };
      if (uploadedVideoUrl) {
        insertPayload.video_url = uploadedVideoUrl;
      }
      if (quotingPost) {
        insertPayload.quoted_post_id = quotingPost.id;
      }

      let { data: postRow, error: postErr } = await supabase
        .from("posts")
        .insert(insertPayload)
        .select("id")
        .single();

      if (postErr && isMissingV2PostColumnError(postErr)) {
        if (uploadedVideoUrl) {
          throw new Error(
            "Para publicar vídeos, execute a migração 0005_social_v2.sql no Supabase."
          );
        }
        if (quotingPost) {
          const legacyRes = await supabase
            .from("posts")
            .insert({
              author_id: profile.id,
              content: buildQuoteFallbackContent(trimmed, quotingPost.id),
              image_urls: imageUrls,
              hashtags,
              has_poll: pollOpen,
            })
            .select("id")
            .single();
          postRow = legacyRes.data;
          postErr = legacyRes.error;
        }
      }

      if (postErr || !postRow) {
        throw new Error(postErr?.message || "Erro ao criar post.");
      }

      if (pollOpen) {
        const { data: pollRow, error: pollErr } = await supabase
          .from("polls")
          .insert({
            post_id: postRow.id,
            expires_at: computePollExpiresAt(pollDuration),
          })
          .select("id")
          .single();

        if (pollErr || !pollRow) {
          throw new Error(pollErr?.message || "Erro ao criar enquete.");
        }

        const { error: optErr } = await supabase.from("poll_options").insert(
          cleanedPoll.map((label, idx) => ({
            poll_id: pollRow.id,
            label,
            position: idx,
          }))
        );

        if (optErr) {
          throw new Error(optErr.message);
        }
      }

      if (activeDraftId) {
        await supabase
          .from("drafts")
          .delete()
          .eq("id", activeDraftId)
          .eq("author_id", profile.id);
      }

      clearComposer();
      showToast("Seu post já está no ar!");
      await onPublished();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao publicar post.");
    } finally {
      setBusy(false);
    }
  }

  if (!profile) {
    return (
      <div className="card-slot" style={{ position: "relative", zIndex: 6 }}>
        <div
          className="card composer spatial-card"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div>
            <strong
              className="inline-icon-text"
              style={{ fontSize: 15 }}
            >
              Quer compartilhar seu momento? <FlowerIcon size={16} />
            </strong>
            <span style={{ color: "var(--muted)", fontSize: 12 }}>
              Entre ou crie sua conta para publicar textos, até 4 fotos e
              enquetes.
            </span>
          </div>
          <button
            type="button"
            className="primary-btn inline-icon-text"
            onClick={() => openAuthModal("signup")}
          >
            Entrar / Criar conta <SparkleIcon size={14} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card-slot" style={{ position: "relative", zIndex: 6 }}>
      <div className="card composer spatial-card" id="composerCard">
        <div className="compose-top">
          <img
            className="avatar"
            src={profile.avatar_url || DEFAULT_AVATAR_URL}
            alt={profile.display_name}
          />
          <div className="compose-input-wrap">
            <textarea
              ref={textareaRef}
              id="postInput"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setCursorPos(e.target.selectionStart);
              }}
              onClick={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart)}
              onKeyUp={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart)}
              onSelect={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart)}
              placeholder={
                quotingPost
                  ? `Responda ao post de @${quotingPost.author.handle} no seu perfil...`
                  : "O que está florescendo por aí? Use @ para marcar alguém"
              }
              maxLength={MAX_POST_LENGTH}
            />
            <MentionAutocomplete
              value={text}
              cursorPos={cursorPos}
              viewerId={profile.id}
              onSelect={(nextValue, nextCursor) => {
                const clipped = nextValue.slice(0, MAX_POST_LENGTH);
                setText(clipped);
                const pos = Math.min(nextCursor, clipped.length);
                setCursorPos(pos);
                setTimeout(() => {
                  const el = textareaRef.current;
                  if (el) {
                    el.focus();
                    el.setSelectionRange(pos, pos);
                  }
                }, 0);
              }}
            />
          </div>
        </div>

        {quotingPost && (
          <div className="quoted-post-card composer-quote-preview">
            <div className="quoted-post-head">
              <div className="quoted-post-author">
                <img
                  className="avatar-xs"
                  src={quotingPost.author.avatar_url || DEFAULT_AVATAR_URL}
                  alt={quotingPost.author.display_name}
                />
                <strong>{quotingPost.author.display_name}</strong>
                <span>@{quotingPost.author.handle}</span>
              </div>
              <button
                type="button"
                className="comment-delete"
                onClick={() => setQuotingPost(null)}
              >
                Remover quote
              </button>
            </div>
            {quotingPost.content ? (
              <p className="quoted-post-body">{quotingPost.content}</p>
            ) : (
              <p className="quoted-post-body" style={{ color: "var(--muted)" }}>
                {quotingPost.image_urls.length > 0
                  ? "Post com fotos"
                  : quotingPost.video_url
                    ? "Post com vídeo"
                    : quotingPost.has_poll
                      ? "Post com enquete"
                      : "Post citado"}
              </p>
            )}
          </div>
        )}

        {videoPreviewUrl && (
          <div className="composer-video-preview">
            <video src={videoPreviewUrl} controls playsInline className="post-video" />
            <button
              type="button"
              className="thumb-remove"
              aria-label="Remover vídeo"
              onClick={removeVideo}
            >
              ×
            </button>
          </div>
        )}

        {images.length > 0 && (
          <div className="composer-grid">
            {images.map((img) => (
              <div className="composer-thumb" key={img.id}>
                <img src={img.previewUrl} alt="Prévia selecionada" />
                <button
                  type="button"
                  className="thumb-remove"
                  aria-label="Remover imagem"
                  onClick={() => removeImage(img.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {pollOpen && (
          <div className="poll-builder">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong style={{ fontSize: 12, color: "var(--pink-dark)" }}>
                Enquete (2 a 4 opções)
              </strong>
              <button
                type="button"
                className="comment-delete"
                onClick={() => setPollOpen(false)}
              >
                Remover enquete
              </button>
            </div>

            {pollOptions.map((opt, idx) => (
              <div className="poll-builder-row" key={idx}>
                <input
                  value={opt}
                  maxLength={60}
                  placeholder={`Opção ${idx + 1}`}
                  onChange={(e) =>
                    setPollOptions((prev) =>
                      prev.map((v, i) => (i === idx ? e.target.value : v))
                    )
                  }
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    className="soft-btn"
                    style={{ padding: "6px 10px" }}
                    onClick={() =>
                      setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}

            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => setPollOptions((prev) => [...prev, ""])}
                >
                  ＋ Opção
                </button>
              )}
              <select
                value={pollDuration}
                onChange={(e) => setPollDuration(e.target.value as PollDuration)}
                style={{ width: "auto", marginLeft: "auto" }}
                aria-label="Duração da enquete"
              >
                <option value="24h">Duração: 24 horas</option>
                <option value="3d">Duração: 3 dias</option>
                <option value="7d">Duração: 7 dias</option>
                <option value="none">Sem prazo</option>
              </select>
            </div>
          </div>
        )}

        <div className="compose-tools">
          <label
            className={`tool-btn inline-icon-text ${images.length > 0 ? "active" : ""}`}
            htmlFor="imageFile"
            style={{ cursor: "pointer" }}
          >
            <ImageIcon size={15} /> Fotos ({images.length}/{MAX_POST_IMAGES})
          </label>
          <input
            ref={fileInputRef}
            id="imageFile"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            hidden
            onChange={handleSelectImages}
          />

          <label
            className={`tool-btn inline-icon-text ${videoFile ? "active" : ""}`}
            htmlFor="videoFile"
            style={{ cursor: "pointer" }}
          >
            <VideoIcon size={15} /> {videoFile ? "Vídeo (1/1)" : "Vídeo"}
          </label>
          <input
            ref={videoInputRef}
            id="videoFile"
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            hidden
            onChange={handleSelectVideo}
          />

          <div className="emoji-wrap" ref={emojiWrapRef}>
            <button
              className={`tool-btn inline-icon-text ${emojiOpen ? "active" : ""}`}
              type="button"
              aria-label="Inserir emoji ou kaomoji"
              aria-expanded={emojiOpen}
              onClick={() => setEmojiOpen((v) => !v)}
            >
              <SmileIcon size={15} /> Emoji
            </button>
            {emojiOpen && (
              <EmojiKaomojiPicker
                onSelect={insertEmoji}
                onClose={() => setEmojiOpen(false)}
              />
            )}
          </div>

          <button
            className={`tool-btn ${pollOpen ? "active" : ""}`}
            type="button"
            onClick={togglePoll}
          >
            ▤ Enquete
          </button>

          <div className="compose-actions-right">
            <span
              className={`char-counter ${
                text.length > MAX_POST_LENGTH - 60 ? "warn" : ""
              }`}
            >
              {text.length}/{MAX_POST_LENGTH}
            </span>
            <button
              type="button"
              className="soft-btn inline-icon-text"
              style={{ padding: "8px 12px", fontSize: 12 }}
              disabled={busy}
              onClick={() => void handleSaveDraft()}
            >
              <PencilIcon size={13} /> Rascunho
            </button>
            <button
              className="post-btn inline-icon-text"
              type="button"
              disabled={busy}
              onClick={() => void handlePublish()}
            >
              {busy ? (
                "Enviando..."
              ) : (
                <>
                  Publicar <SparkleIcon size={14} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
