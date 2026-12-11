"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL, formatRelativeTime } from "@/lib/format";
import { fetchNotifications } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useSpatialTilt } from "@/components/SpatialScene";
import { CloudIcon, HeartIcon, SparkleIcon } from "@/components/MimiIcons";
import type { NotificationView } from "@/types/database";

function describeNotification(n: NotificationView): string {
  if (n.type === "like") return "curtiu o seu post";
  if (n.type === "comment") return "comentou no seu post";
  if (n.type === "reply") return "respondeu ao seu comentário";
  if (n.type === "repost") return "repostou o seu post";
  if (n.type === "quote") return "citou o seu post no perfil";
  if (n.type === "mention") return "mencionou você";
  return "começou a seguir você";
}

export function NotificationsView() {
  const supabase = useMemo(() => createClient(), []);
  const {
    profile,
    authLoading,
    openAuthModal,
    setUnreadCount,
    showToast,
  } = useMimi();

  const containerRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<NotificationView[]>([]);
  const [loading, setLoading] = useState(true);

  useSpatialTilt(containerRef, [items.length]);

  const loadNotifications = useCallback(async () => {
    if (!profile) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchNotifications(supabase, profile.id);
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, [supabase, profile]);

  useEffect(() => {
    if (!authLoading) void loadNotifications();
  }, [authLoading, loadNotifications]);

  async function markAllRead() {
    if (!profile) return;
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("recipient_id", profile.id)
      .is("read_at", null);

    if (error) {
      showToast("Não foi possível atualizar notificações.");
      return;
    }
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
    setUnreadCount(0);
    showToast("Tudo marcado como lido");
  }

  const hasUnread = items.some((n) => !n.read_at);

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              Suas notificações <HeartIcon size={20} filled />
            </h1>
            <p>Curtidas, comentários, reposts e novos seguidores em tempo real.</p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <HeartIcon size={20} filled />
            </div>
          </div>
        </div>
      </div>

      {!authLoading && !profile ? (
        <div className="card empty">
          <span>
            <HeartIcon size={30} filled />
          </span>
          Entre na sua conta para acompanhar suas notificações.
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary-btn inline-icon-text"
              onClick={() => openAuthModal("login")}
            >
              Entrar <SparkleIcon size={14} />
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="card empty">
          <span>
            <CloudIcon size={30} />
          </span>
          Carregando notificações...
        </div>
      ) : items.length === 0 ? (
        <div className="card empty">
          <span>
            <SparkleIcon size={30} />
          </span>
          Você está em dia com as notificações!
        </div>
      ) : (
        <>
          {hasUnread && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
              <button
                type="button"
                className="soft-btn"
                onClick={() => void markAllRead()}
              >
                Marcar todas como lidas ✓
              </button>
            </div>
          )}

          {items.map((n) => (
            <div className="card-slot" key={n.id}>
              <div
                className={`card notif-item spatial-card ${
                  !n.read_at ? "unread" : ""
                }`}
              >
                <Link href={`/u/${n.actor.handle}`}>
                  <img
                    className="avatar"
                    src={n.actor.avatar_url || DEFAULT_AVATAR_URL}
                    alt={n.actor.display_name}
                  />
                </Link>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>
                    <Link href={`/u/${n.actor.handle}`}>
                      <strong>{n.actor.display_name}</strong>{" "}
                      <span style={{ color: "var(--muted)", fontSize: 12 }}>
                        @{n.actor.handle}
                      </span>
                    </Link>{" "}
                    {describeNotification(n)}
                  </div>
                  {n.post?.content && (
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--muted)",
                        marginTop: 4,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      &ldquo;{n.post.content}&rdquo;
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: 11,
                      color: "#b2a4ae",
                      marginTop: 4,
                    }}
                  >
                    {formatRelativeTime(n.created_at)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
