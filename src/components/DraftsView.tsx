"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeTime } from "@/lib/format";
import { fetchDrafts } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useSpatialTilt } from "@/components/SpatialScene";
import { CloudIcon, PencilIcon, SparkleIcon } from "@/components/MimiIcons";
import type { DraftView } from "@/types/database";

export function DraftsView() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { profile, authLoading, openAuthModal, setPendingDraft, showToast } =
    useMimi();

  const containerRef = useRef<HTMLDivElement>(null);
  const [drafts, setDrafts] = useState<DraftView[]>([]);
  const [loading, setLoading] = useState(true);

  useSpatialTilt(containerRef, [drafts.length]);

  const loadDrafts = useCallback(async () => {
    if (!profile) {
      setDrafts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchDrafts(supabase, profile.id);
      setDrafts(list);
    } finally {
      setLoading(false);
    }
  }, [supabase, profile]);

  useEffect(() => {
    if (!authLoading) void loadDrafts();
  }, [authLoading, loadDrafts]);

  async function handleDelete(id: string) {
    if (!profile) return;
    const { error } = await supabase
      .from("drafts")
      .delete()
      .eq("id", id)
      .eq("author_id", profile.id);
    if (error) {
      showToast("Erro ao excluir rascunho.");
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    showToast("Rascunho excluído.");
  }

  function handleReopen(draft: DraftView) {
    setPendingDraft(draft);
    router.push("/");
  }

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              Seus rascunhos <PencilIcon size={20} />
            </h1>
            <p>Ideias guardadas para terminar no seu tempo.</p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <PencilIcon size={20} />
            </div>
          </div>
        </div>
      </div>

      {!authLoading && !profile ? (
        <div className="card empty">
          <span>
            <PencilIcon size={30} />
          </span>
          Entre na sua conta para acessar seus rascunhos.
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
          Carregando rascunhos...
        </div>
      ) : drafts.length === 0 ? (
        <div className="card empty">
          <span>
            <PencilIcon size={30} />
          </span>
          Seus rascunhos estão vazios. Clique em &ldquo;Rascunho&rdquo; ao escrever
          um post para guardar aqui!
        </div>
      ) : (
        drafts.map((d) => (
          <div className="card-slot" key={d.id}>
            <div className="card draft-card spatial-card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 11,
                  color: "var(--muted)",
                }}
              >
                <span>Atualizado {formatRelativeTime(d.updated_at)}</span>
                <span>
                  {d.image_urls.length > 0
                    ? `▧ ${d.image_urls.length} foto(s)`
                    : d.poll_options.length >= 2
                    ? `▤ Enquete (${d.poll_options.length} opções)`
                    : "Texto"}
                </span>
              </div>

              <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                {d.content || "(Sem texto)"}
              </div>

              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => void handleDelete(d.id)}
                >
                  Excluir
                </button>
                <button
                  type="button"
                  className="primary-btn inline-icon-text"
                  style={{ padding: "8px 14px", fontSize: 12 }}
                  onClick={() => handleReopen(d)}
                >
                  Continuar no compositor <SparkleIcon size={13} />
                </button>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
