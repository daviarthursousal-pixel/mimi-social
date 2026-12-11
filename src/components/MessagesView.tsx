"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL, formatRelativeTime } from "@/lib/format";
import {
  fetchConversations,
  fetchDmPartnerByHandle,
  fetchThreadMessages,
  isMissingDmTableError,
  markThreadAsRead,
  searchDmRecipients,
  type DmProfileSummary,
} from "@/lib/dm-data";
import { useMimi } from "@/components/MimiContext";
import { useSpatialTilt } from "@/components/SpatialScene";
import type { ConversationPreview, DirectMessageView } from "@/types/database";

const MAX_DM_LENGTH = 1000;

export function MessagesView() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const targetHandleParam = searchParams.get("para") ?? "";

  const {
    profile,
    authLoading,
    openAuthModal,
    refreshUnreadDmCount,
    showToast,
  } = useMimi();

  const containerRef = useRef<HTMLDivElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [activePartner, setActivePartner] = useState<DmProfileSummary | null>(
    null
  );
  const [messages, setMessages] = useState<DirectMessageView[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [missingSchema, setMissingSchema] = useState(false);

  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);

  const [peopleQuery, setPeopleQuery] = useState("");
  const [peopleResults, setPeopleResults] = useState<DmProfileSummary[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);

  useSpatialTilt(containerRef, [
    conversations.length,
    activePartner?.id,
    messages.length,
  ]);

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

  // Scroll to bottom when messages change
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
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

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !activePartner || sending) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;

    setSending(true);
    const { data, error } = await supabase
      .from("direct_messages")
      .insert({
        sender_id: profile.id,
        recipient_id: activePartner.id,
        content: trimmed,
      })
      .select("id, sender_id, recipient_id, content, read_at, created_at")
      .single();
    setSending(false);

    if (error || !data) {
      if (isMissingDmTableError(error)) {
        setMissingSchema(true);
        showToast(
          "Execute a migração 0003_replies_and_dm.sql no Supabase primeiro."
        );
      } else {
        showToast("Não foi possível enviar a mensagem para este usuário.");
      }
      return;
    }

    const created = data as DirectMessageView;
    setMessages((prev) =>
      prev.some((m) => m.id === created.id) ? prev : [...prev, created]
    );
    setDraftText("");
    void loadConversations();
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

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1>Mensagens privadas</h1>
            <p>
              Converse diretamente com outras pessoas da comunidade em tempo real.
            </p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">✉</div>
          </div>
        </div>
      </div>

      {!authLoading && !profile ? (
        <div className="card empty">
          <span>✉</span>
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
              Execute o arquivo <code>supabase/migrations/0003_replies_and_dm.sql</code>{" "}
              no SQL Editor do Supabase para ativar mensagens privadas e respostas em
              comentários.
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
                                {convo.last_message.content}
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
                  </header>

                  <div className="dm-messages">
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
                        return (
                          <div
                            key={msg.id}
                            className={`dm-bubble-row ${mine ? "mine" : "theirs"}`}
                          >
                            <div className={`dm-bubble ${mine ? "mine" : "theirs"}`}>
                              <div>{msg.content}</div>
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
                    <div ref={threadEndRef} />
                  </div>

                  <form className="dm-compose" onSubmit={handleSendMessage}>
                    <input
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      maxLength={MAX_DM_LENGTH}
                      placeholder={`Escreva uma mensagem para @${activePartner.handle}...`}
                    />
                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={sending || !draftText.trim()}
                    >
                      {sending ? "Enviando..." : "Enviar"}
                    </button>
                  </form>
                </>
              ) : (
                <div className="dm-empty-thread">
                  Selecione uma conversa ao lado ou busque um @usuário para
                  enviar uma mensagem privada.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
