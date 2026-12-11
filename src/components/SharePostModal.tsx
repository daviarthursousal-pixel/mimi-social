"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { searchDmRecipients, type DmProfileSummary } from "@/lib/dm-data";
import { DEFAULT_AVATAR_URL } from "@/lib/format";
import { downloadPostAsCardPng, downloadPostToDevice } from "@/lib/post-download";
import { useMimi } from "@/components/MimiContext";
import { DownloadIcon, ShareIcon } from "@/components/MimiIcons";
import type { PostView } from "@/types/database";

export function SharePostModal({
  post,
  onClose,
}: {
  post: PostView;
  onClose: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const { profile, openAuthModal, showToast } = useMimi();

  const [query, setQuery] = useState("");
  const [recipients, setRecipients] = useState<DmProfileSummary[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [sendingToId, setSendingToId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const shareUrl = useMemo(() => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/p/${post.id}`;
    }
    return `https://mimi-social.vercel.app/p/${post.id}`;
  }, [post.id]);

  const shareSummary = useMemo(() => {
    const snippet = post.content.trim().slice(0, 120);
    return snippet
      ? `Post de @${post.author.handle}: "${snippet}"`
      : `Veja este post de @${post.author.handle} na Mimi`;
  }, [post.author.handle, post.content]);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingPeople(true);
      try {
        const list = await searchDmRecipients(supabase, profile.id, query);
        if (!cancelled) setRecipients(list);
      } catch {
        if (!cancelled) setRecipients([]);
      } finally {
        if (!cancelled) setLoadingPeople(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [profile, query, supabase]);

  async function handleSendDm(target: DmProfileSummary) {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    setSendingToId(target.id);
    try {
      const snippet = post.content.trim().slice(0, 160);
      const messageContent = snippet
        ? `Compartilhou um post de @${post.author.handle}: "${snippet}"\n${shareUrl}`
        : `Compartilhou um post de @${post.author.handle}:\n${shareUrl}`;

      const { error } = await supabase.from("direct_messages").insert({
        sender_id: profile.id,
        recipient_id: target.id,
        content: messageContent,
      });

      if (error) throw new Error(error.message);
      showToast(`Post enviado para @${target.handle} na DM`);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao enviar por DM.");
    } finally {
      setSendingToId(null);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Link do post copiado");
    } catch {
      showToast(shareUrl);
    }
  }

  async function handleNativeShare() {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Mimi — @${post.author.handle}`,
          text: shareSummary,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopyLink();
  }

  async function handleDownload(mode: "auto" | "card") {
    setDownloading(true);
    try {
      if (mode === "card") {
        await downloadPostAsCardPng(post);
        showToast("Cartão do post salvo no dispositivo");
      } else {
        const kind = await downloadPostToDevice(post);
        showToast(
          kind === "media"
            ? "Mídia do post baixada para o dispositivo"
            : "Cartão do post salvo no dispositivo",
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao baixar post.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal share-modal">
        <div className="share-modal-head">
          <h2 className="inline-icon-text" style={{ margin: 0 }}>
            <ShareIcon size={17} /> Compartilhar post
          </h2>
          <button
            type="button"
            className="soft-btn"
            style={{ padding: "5px 10px", fontSize: 12 }}
            onClick={onClose}
          >
            Fechar
          </button>
        </div>

        <p style={{ marginTop: 6, marginBottom: 12 }}>
          Envie na DM, compartilhe em outros apps ou baixe este post para o seu
          dispositivo.
        </p>

        <div className="share-quick-actions">
          <button
            type="button"
            className="primary-btn"
            style={{ padding: "8px 12px", fontSize: 12 }}
            onClick={() => void handleNativeShare()}
          >
            Compartilhar em outros apps
          </button>
          <button
            type="button"
            className="soft-btn"
            style={{ padding: "8px 12px", fontSize: 12 }}
            onClick={() => void handleCopyLink()}
          >
            Copiar link
          </button>
          <a
            className="soft-btn"
            style={{ padding: "8px 12px", fontSize: 12 }}
            href={`https://wa.me/?text=${encodeURIComponent(`${shareSummary} ${shareUrl}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="soft-btn"
            style={{ padding: "8px 12px", fontSize: 12 }}
            href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareSummary)}&url=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noreferrer"
          >
            X
          </a>
        </div>

        <div className="share-download-bar">
          <button
            type="button"
            className="soft-btn inline-icon-text"
            style={{ padding: "8px 12px", fontSize: 12 }}
            disabled={downloading}
            onClick={() => void handleDownload("auto")}
          >
            <DownloadIcon size={14} />
            {downloading
              ? "Baixando..."
              : post.video_url || post.image_urls.length > 0
                ? "Baixar mídia no dispositivo"
                : "Baixar imagem do post"}
          </button>
          {(post.video_url || post.image_urls.length > 0) && (
            <button
              type="button"
              className="soft-btn"
              style={{ padding: "8px 12px", fontSize: 12 }}
              disabled={downloading}
              onClick={() => void handleDownload("card")}
            >
              Baixar cartão PNG
            </button>
          )}
        </div>

        <div className="share-dm-section">
          <strong style={{ fontSize: 13 }}>Enviar por mensagem direta (DM)</strong>
          {profile ? (
            <>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pessoa por @handle ou nome..."
                style={{ marginTop: 8 }}
              />
              <div className="share-dm-list">
                {loadingPeople ? (
                  <p className="share-dm-empty">Buscando contatos...</p>
                ) : recipients.length === 0 ? (
                  <p className="share-dm-empty">Nenhum perfil encontrado.</p>
                ) : (
                  recipients.map((person) => (
                    <div key={person.id} className="share-dm-row">
                      <div className="share-dm-person">
                        <img
                          className="avatar-xs"
                          src={person.avatar_url || DEFAULT_AVATAR_URL}
                          alt={person.display_name}
                        />
                        <div>
                          <strong>{person.display_name}</strong>
                          <span>@{person.handle}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="soft-btn"
                        style={{ padding: "5px 11px", fontSize: 12 }}
                        disabled={sendingToId === person.id}
                        onClick={() => void handleSendDm(person)}
                      >
                        {sendingToId === person.id ? "Enviando..." : "Enviar"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="soft-btn"
                onClick={() => openAuthModal("login")}
              >
                Entre na sua conta para enviar por DM
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
