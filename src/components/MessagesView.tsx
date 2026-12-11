"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_AVATAR_URL,
  formatRelativeTime,
  isSafeMediaUrl,
  textMentionsHandle,
  validateDmMediaFile,
} from "@/lib/format";
import {
  fetchConversations,
  fetchDmPartnerByHandle,
  fetchThreadMessages,
  isMissingDmMediaColumnError,
  isMissingDmTableError,
  markThreadAsRead,
  searchDmRecipients,
  type DmProfileSummary,
} from "@/lib/dm-data";
import { uploadDmMediaFile } from "@/lib/storage";
import { useMimi } from "@/components/MimiContext";
import { useCall } from "@/components/CallContext";
import { EmojiKaomojiPicker } from "@/components/EmojiKaomojiPicker";
import { MentionAutocomplete } from "@/components/MentionAutocomplete";
import { useSpatialTilt } from "@/components/SpatialScene";
import {
  EnvelopeIcon,
  ImageIcon,
  PhoneIcon,
  ScreenShareIcon,
  SmileIcon,
  VideoIcon,
} from "@/components/MimiIcons";
import type { ConversationPreview, DirectMessageView } from "@/types/database";

const MAX_DM_LENGTH = 1000;

interface PendingDmAttachment {
  file: File;
  previewUrl: string;
  mediaType: "image" | "video";
}

function renderDmText(content: string) {
  const parts = content.split(/(@[a-zA-Z0-9._]{2,24})/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 2) {
      const handle = part.slice(1).toLowerCase();
      return (
        <Link
          key={idx}
          href={`/u/${encodeURIComponent(handle)}`}
          className="mention"
        >
          {part}
        </Link>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MessagesView() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const targetHandleParam = searchParams.get("para") ?? "";

  const {
    profile,
    authLoading,
    openAuthModal,
    openLightbox,
    refreshUnreadDmCount,
    showToast,
  } = useMimi();
  const { status: callStatus, startCall } = useCall();

  const containerRef = useRef<HTMLDivElement>(null);
  const messagesListRef = useRef<HTMLDivElement>(null);
  const dmInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const dmEmojiWrapRef = useRef<HTMLDivElement>(null);

  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [activePartner, setActivePartner] = useState<DmProfileSummary | null>(
    null
  );
  const [messages, setMessages] = useState<DirectMessageView[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [missingSchema, setMissingSchema] = useState(false);

  const [draftText, setDraftText] = useState("");
  const [dmCursorPos, setDmCursorPos] = useState<number | null>(null);
  const [attachment, setAttachment] = useState<PendingDmAttachment | null>(
    null
  );
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const [peopleQuery, setPeopleQuery] = useState("");
  const [peopleResults, setPeopleResults] = useState<DmProfileSummary[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);

  useSpatialTilt(containerRef, [
    conversations.length,
    activePartner?.id,
    messages.length,
  ]);

  const clearAttachment = useCallback(() => {
    setAttachment((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
  }, []);

  useEffect(() => {
    if (!emojiOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        dmEmojiWrapRef.current &&
        !dmEmojiWrapRef.current.contains(e.target as Node)
      ) {
        setEmojiOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [emojiOpen]);

  useEffect(() => {
    return () => {
      if (attachment) URL.revokeObjectURL(attachment.previewUrl);
    };
  }, [attachment]);

  const loadConversations = useCallback(async () => {
    if (!profile) {
      setConversations([]);
      setLoadingList(false);
      return;
    }
    const res = await fetchConversations(supabase, profile.id);
    setMissingSchema(res.missingSchema);
    setConversations(res.conversations);
    setLoadingList(false);
  }, [supabase, profile]);

  const openPartnerThread = useCallback(
    async (partner: DmProfileSummary) => {
      if (!profile) return;
      setActivePartner(partner);
      setEmojiOpen(false);
      setLoadingThread(true);
      const res = await fetchThreadMessages(supabase, profile.id, partner.id);
      setMissingSchema((prev) => prev || res.missingSchema);
      setMessages(res.messages);
      setLoadingThread(false);

      const hasUnreadFromPartner = res.messages.some(
        (m) => m.sender_id === partner.id && !m.read_at
      );
      if (hasUnreadFromPartner) {
        await markThreadAsRead(supabase, profile.id, partner.id);
        setConversations((prev) =>
          prev.map((c) =>
            c.partner.id === partner.id ? { ...c, unread_count: 0 } : c
          )
        );
        await refreshUnreadDmCount();
      }
    },
    [supabase, profile, refreshUnreadDmCount]
  );

  useEffect(() => {
    if (authLoading) return;
    void loadConversations();
  }, [authLoading, loadConversations]);

  // Resolve ?para=<handle> deep link from profile pages
  useEffect(() => {
    if (authLoading || !profile || !targetHandleParam.trim()) return;
    let cancelled = false;
    void (async () => {
      const target = await fetchDmPartnerByHandle(supabase, targetHandleParam);
      if (cancelled) return;
      if (!target) {
        showToast(`Perfil @${targetHandleParam} não encontrado.`);
        return;
      }
      if (target.id === profile.id) {
        showToast("Você não pode enviar mensagem privada para si mesmo.");
        return;
      }
      await openPartnerThread(target);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    profile,
    targetHandleParam,
    supabase,
    openPartnerThread,
    showToast,
  ]);

  // Search people to start a new DM
  useEffect(() => {
    if (!profile) {
      setPeopleResults([]);
      return;
    }
    const trimmed = peopleQuery.trim();
    if (!trimmed) {
      setPeopleResults([]);
      return;
    }

    let cancelled = false;
    setSearchingPeople(true);
    const timer = setTimeout(() => {
      void (async () => {
        const list = await searchDmRecipients(supabase, profile.id, trimmed);
        if (!cancelled) {
          setPeopleResults(list);
          setSearchingPeople(false);
        }
      })();
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [peopleQuery, profile, supabase]);

  // Scroll only inside the messages container when thread or message count changes
  useEffect(() => {
    const el = messagesListRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, activePartner?.id]);

  // Realtime updates for incoming and sent direct messages
  useEffect(() => {
    if (!profile?.id) return;

    const channel = supabase
      .channel(`mimi-dm-thread-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${profile.id}`,
        },
        (payload) => {
          const msg = payload.new as DirectMessageView;
          void loadConversations();
          if (activePartner && msg.sender_id === activePartner.id) {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
            );
            void markThreadAsRead(supabase, profile.id, activePartner.id).then(
              () => refreshUnreadDmCount()
            );
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${profile.id}`,
        },
        (payload) => {
          const msg = payload.new as DirectMessageView;
          void loadConversations();
          if (activePartner && msg.recipient_id === activePartner.id) {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
            );
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "direct_messages",
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
          void loadConversations();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    profile?.id,
    activePartner,
    supabase,
    loadConversations,
    refreshUnreadDmCount,
  ]);

  function handleSelectMedia(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const check = validateDmMediaFile(file);
    if ("error" in check) {
      showToast(check.error);
      e.target.value = "";
      return;
    }

    clearAttachment();
    setAttachment({
      file,
      previewUrl: URL.createObjectURL(file),
      mediaType: check.kind,
    });
    setEmojiOpen(false);
  }

  function insertEmoji(emoji: string) {
    const el = dmInputRef.current;
    if (!el) {
      setDraftText((prev) => (prev + emoji).slice(0, MAX_DM_LENGTH));
      return;
    }
    const start = el.selectionStart ?? draftText.length;
    const end = el.selectionEnd ?? draftText.length;
    const next = (
      draftText.slice(0, start) +
      emoji +
      draftText.slice(end)
    ).slice(0, MAX_DM_LENGTH);
    setDraftText(next);
    setTimeout(() => {
      el.focus();
      const pos = Math.min(start + emoji.length, next.length);
      el.setSelectionRange(pos, pos);
    }, 0);
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !activePartner || sending) return;
    const trimmed = draftText.trim();
    if (!trimmed && !attachment) return;

    setSending(true);
    try {
      let mediaUrl: string | null = null;
      let mediaType: "image" | "video" | null = null;

      if (attachment) {
        const uploaded = await uploadDmMediaFile(
          supabase,
          profile.id,
          attachment.file
        );
        mediaUrl = uploaded.url;
        mediaType = uploaded.mediaType;
      }

      const payload: {
        sender_id: string;
        recipient_id: string;
        content: string;
        media_url?: string | null;
        media_type?: "image" | "video" | null;
      } = {
        sender_id: profile.id,
        recipient_id: activePartner.id,
        content: trimmed,
      };

      if (mediaUrl && mediaType) {
        payload.media_url = mediaUrl;
        payload.media_type = mediaType;
      }

      const selectCols = mediaUrl
        ? "id, sender_id, recipient_id, content, media_url, media_type, read_at, created_at"
        : "id, sender_id, recipient_id, content, read_at, created_at";

      const { data, error } = await supabase
        .from("direct_messages")
        .insert(payload)
        .select(selectCols)
        .single();

      if (error || !data) {
        if (isMissingDmTableError(error)) {
          setMissingSchema(true);
          showToast(
            "Execute a migração 0003_replies_and_dm.sql no Supabase primeiro."
          );
        } else if (isMissingDmMediaColumnError(error)) {
          showToast(
            "Execute a migração 0004_dm_media.sql no Supabase para enviar imagens e vídeos nas DMs."
          );
        } else {
          showToast("Não foi possível enviar a mensagem para este usuário.");
        }
        return;
      }

      const created = data as unknown as DirectMessageView;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setDraftText("");
      clearAttachment();
      setEmojiOpen(false);
      void loadConversations();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Erro ao enviar mídia na mensagem."
      );
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteMessage(messageId: string) {
    if (!profile) return;
    const { error } = await supabase
      .from("direct_messages")
      .delete()
      .eq("id", messageId)
      .eq("sender_id", profile.id);
    if (error) {
      showToast("Não foi possível excluir a mensagem.");
      return;
    }
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    void loadConversations();
  }

  function formatConvoSnippet(msg: DirectMessageView): string {
    if (msg.content.trim()) return msg.content;
    if (msg.media_type === "video") return "[Vídeo]";
    if (msg.media_type === "image") return "[Imagem]";
    return "";
  }

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1>Mensagens privadas</h1>
            <p>
              Converse diretamente com texto, emojis, imagens e vídeos em tempo
              real.
            </p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <EnvelopeIcon size={20} />
            </div>
          </div>
        </div>
      </div>

      {!authLoading && !profile ? (
        <div className="card empty">
          <span>
            <EnvelopeIcon size={30} />
          </span>
          Entre na sua conta para enviar e receber mensagens privadas.
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary-btn"
              onClick={() => openAuthModal("login")}
            >
              Entrar
            </button>
          </div>
        </div>
      ) : (
        <>
          {missingSchema && (
            <div className="card dm-notice">
              A tabela <code>direct_messages</code> ainda não existe no Supabase.
              Execute os arquivos{" "}
              <code>supabase/migrations/0003_replies_and_dm.sql</code> e{" "}
              <code>supabase/migrations/0004_dm_media.sql</code> no SQL Editor do
              Supabase.
            </div>
          )}

          <div
            className={`card dm-shell ${
              activePartner ? "has-active-thread" : ""
            }`}
          >
            <aside className="dm-sidebar">
              <div className="dm-search-wrap">
                <input
                  type="search"
                  className="dm-search-input"
                  value={peopleQuery}
                  onChange={(e) => setPeopleQuery(e.target.value)}
                  placeholder="Buscar @usuário para conversar..."
                  aria-label="Buscar usuário para mensagem privada"
                />
              </div>

              {peopleQuery.trim() ? (
                <div className="dm-list">
                  <div className="dm-section-label">
                    {searchingPeople ? "Buscando pessoas..." : "Iniciar conversa"}
                  </div>
                  {!searchingPeople && peopleResults.length === 0 ? (
                    <div className="dm-empty-side">
                      Nenhuma pessoa encontrada com esse nome ou @usuário.
                    </div>
                  ) : (
                    peopleResults.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        className={`dm-convo-item ${
                          activePartner?.id === person.id ? "active" : ""
                        }`}
                        onClick={() => {
                          setPeopleQuery("");
                          setPeopleResults([]);
                          void openPartnerThread(person);
                        }}
                      >
                        <img
                          className="avatar"
                          src={person.avatar_url || DEFAULT_AVATAR_URL}
                          alt={person.display_name}
                        />
                        <div className="dm-convo-meta">
                          <strong>{person.display_name}</strong>
                          <span>@{person.handle}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="dm-list">
                  <div className="dm-section-label">Conversas recentes</div>
                  {loadingList ? (
                    <div className="dm-empty-side">Carregando conversas...</div>
                  ) : conversations.length === 0 ? (
                    <div className="dm-empty-side">
                      Nenhuma conversa ainda. Busque um @usuário acima ou abra um
                      perfil e clique em Mensagem.
                    </div>
                  ) : (
                    conversations.map((convo) => {
                      const isActive = activePartner?.id === convo.partner.id;
                      const previewPrefix =
                        convo.last_message.sender_id === profile?.id
                          ? "Você: "
                          : "";
                      return (
                        <button
                          key={convo.partner.id}
                          type="button"
                          className={`dm-convo-item ${isActive ? "active" : ""}`}
                          onClick={() => void openPartnerThread(convo.partner)}
                        >
                          <img
                            className="avatar"
                            src={convo.partner.avatar_url || DEFAULT_AVATAR_URL}
                            alt={convo.partner.display_name}
                          />
                          <div className="dm-convo-meta">
                            <div className="dm-convo-top">
                              <strong>{convo.partner.display_name}</strong>
                              <time>
                                {formatRelativeTime(
                                  convo.last_message.created_at
                                )}
                              </time>
                            </div>
                            <div className="dm-convo-bottom">
                              <span className="dm-convo-snippet">
                                {previewPrefix}
                                {formatConvoSnippet(convo.last_message)}
                              </span>
                              {convo.unread_count > 0 && (
                                <span className="dm-unread-pill">
                                  {convo.unread_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </aside>

            <section className="dm-thread">
              {activePartner ? (
                <>
                  <header className="dm-thread-head">
                    <button
                      type="button"
                      className="soft-btn dm-back-btn"
                      onClick={() => setActivePartner(null)}
                    >
                      ← Voltar
                    </button>
                    <Link
                      href={`/u/${activePartner.handle}`}
                      className="dm-partner-link"
                    >
                      <img
                        className="avatar"
                        src={activePartner.avatar_url || DEFAULT_AVATAR_URL}
                        alt={activePartner.display_name}
                      />
                      <div>
                        <strong>{activePartner.display_name}</strong>
                        <span>@{activePartner.handle}</span>
                      </div>
                    </Link>
                    <div className="dm-call-actions">
                      <button
                        type="button"
                        className="dm-call-btn"
                        disabled={callStatus !== "idle"}
                        title="Chamada de voz"
                        aria-label="Iniciar chamada de voz"
                        onClick={() => void startCall(activePartner, "audio")}
                      >
                        <PhoneIcon size={16} />
                      </button>
                      <button
                        type="button"
                        className="dm-call-btn"
                        disabled={callStatus !== "idle"}
                        title="Chamada de vídeo"
                        aria-label="Iniciar chamada de vídeo"
                        onClick={() => void startCall(activePartner, "video")}
                      >
                        <VideoIcon size={16} />
                      </button>
                      <button
                        type="button"
                        className="dm-call-btn"
                        disabled={callStatus !== "idle"}
                        title="Compartilhar tela em chamada"
                        aria-label="Compartilhar tela em chamada"
                        onClick={() => void startCall(activePartner, "screen")}
                      >
                        <ScreenShareIcon size={16} />
                      </button>
                    </div>
                  </header>

                  <div className="dm-messages" ref={messagesListRef}>
                    {loadingThread ? (
                      <div className="dm-empty-thread">
                        Carregando mensagens...
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="dm-empty-thread">
                        Diga oi para @{activePartner.handle} para começar a
                        conversa.
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const mine = msg.sender_id === profile?.id;
                        const hasValidMedia =
                          msg.media_url && isSafeMediaUrl(msg.media_url);
                        const mentionsMe =
                          !mine &&
                          Boolean(profile?.handle) &&
                          textMentionsHandle(msg.content, profile!.handle);
                        return (
                          <div
                            key={msg.id}
                            className={`dm-bubble-row ${mine ? "mine" : "theirs"}`}
                          >
                            <div
                              className={`dm-bubble ${mine ? "mine" : "theirs"} ${
                                mentionsMe ? "mentioned" : ""
                              }`}
                            >
                              {mentionsMe && (
                                <span className="dm-mention-badge">
                                  Mencionou você
                                </span>
                              )}
                              {hasValidMedia && msg.media_type === "image" && (
                                <button
                                  type="button"
                                  className="dm-media-img-btn"
                                  onClick={() => openLightbox(msg.media_url!)}
                                  aria-label="Ampliar imagem da mensagem"
                                >
                                  <img
                                    src={msg.media_url!}
                                    alt="Imagem enviada na conversa"
                                    className="dm-media-img"
                                    loading="lazy"
                                  />
                                </button>
                              )}
                              {hasValidMedia && msg.media_type === "video" && (
                                <video
                                  src={msg.media_url!}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="dm-media-video"
                                />
                              )}
                              {msg.content && (
                                <div className="dm-msg-text">
                                  {renderDmText(msg.content)}
                                </div>
                              )}
                              <div className="dm-bubble-meta">
                                <span>{formatRelativeTime(msg.created_at)}</span>
                                {mine && (
                                  <button
                                    type="button"
                                    className="dm-delete-btn"
                                    aria-label="Excluir mensagem"
                                    onClick={() =>
                                      void handleDeleteMessage(msg.id)
                                    }
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {attachment && (
                    <div className="dm-attachment-preview">
                      {attachment.mediaType === "image" ? (
                        <img
                          src={attachment.previewUrl}
                          alt="Prévia da imagem"
                          className="dm-preview-thumb"
                        />
                      ) : (
                        <video
                          src={attachment.previewUrl}
                          className="dm-preview-thumb"
                          muted
                          playsInline
                        />
                      )}
                      <div className="dm-preview-info">
                        <strong>
                          {attachment.mediaType === "video"
                            ? "Vídeo selecionado"
                            : "Imagem selecionada"}
                        </strong>
                        <span>{attachment.file.name}</span>
                      </div>
                      <button
                        type="button"
                        className="soft-btn"
                        style={{ padding: "5px 9px", fontSize: 11 }}
                        onClick={clearAttachment}
                      >
                        Remover
                      </button>
                    </div>
                  )}

                  <form className="dm-compose" onSubmit={handleSendMessage}>
                    <div className="dm-compose-tools">
                      <label
                        className="dm-tool-btn"
                        title="Enviar imagem"
                        aria-label="Enviar imagem"
                      >
                        <ImageIcon size={16} />
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          hidden
                          onChange={handleSelectMedia}
                        />
                      </label>

                      <label
                        className="dm-tool-btn"
                        title="Enviar vídeo"
                        aria-label="Enviar vídeo"
                      >
                        <VideoIcon size={16} />
                        <input
                          ref={videoInputRef}
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          hidden
                          onChange={handleSelectMedia}
                        />
                      </label>

                      <div className="emoji-wrap" ref={dmEmojiWrapRef}>
                        <button
                          type="button"
                          className={`dm-tool-btn ${emojiOpen ? "active" : ""}`}
                          title="Inserir emoji ou kaomoji"
                          aria-label="Inserir emoji ou kaomoji"
                          aria-expanded={emojiOpen}
                          onClick={() => setEmojiOpen((v) => !v)}
                        >
                          <SmileIcon size={16} />
                        </button>
                        {emojiOpen && (
                          <EmojiKaomojiPicker
                            onSelect={insertEmoji}
                            onClose={() => setEmojiOpen(false)}
                          />
                        )}
                      </div>
                    </div>

                    <div className="mention-input-host dm-input-host">
                      <MentionAutocomplete
                        value={draftText}
                        cursorPos={dmCursorPos}
                        viewerId={profile?.id}
                        placement="top"
                        onSelect={(nextValue, nextCursor) => {
                          const clipped = nextValue.slice(0, MAX_DM_LENGTH);
                          setDraftText(clipped);
                          const pos = Math.min(nextCursor, clipped.length);
                          setDmCursorPos(pos);
                          setTimeout(() => {
                            const el = dmInputRef.current;
                            if (el) {
                              el.focus();
                              el.setSelectionRange(pos, pos);
                            }
                          }, 0);
                        }}
                      />
                      <input
                        ref={dmInputRef}
                        value={draftText}
                        onChange={(e) => {
                          setDraftText(e.target.value);
                          setDmCursorPos(e.target.selectionStart);
                        }}
                        onClick={(e) => setDmCursorPos((e.target as HTMLInputElement).selectionStart)}
                        onKeyUp={(e) => setDmCursorPos((e.target as HTMLInputElement).selectionStart)}
                        maxLength={MAX_DM_LENGTH}
                        placeholder={`Escreva para @${activePartner.handle}... (@ para marcar)`}
                      />
                    </div>
                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={sending || (!draftText.trim() && !attachment)}
                    >
                      {sending ? "Enviando..." : "Enviar"}
                    </button>
                  </form>
                </>
              ) : (
                <div className="dm-empty-thread">
                  Selecione uma conversa ao lado ou busque um @usuário para
                  enviar mensagens com texto, emojis, fotos ou vídeos.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
