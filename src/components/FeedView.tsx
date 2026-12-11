"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchFeedPage } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useFeedAnimations } from "@/components/SpatialScene";
import { Composer } from "@/components/Composer";
import { PostCard } from "@/components/PostCard";
import {
  CloudIcon,
  FlowerIcon,
  SparkleIcon,
  SproutIcon,
} from "@/components/MimiIcons";
import type { FeedTab, PostView } from "@/types/database";

export function FeedView() {
  const supabase = useMemo(() => createClient(), []);
  const { profile, openAuthModal } = useMimi();

  const feedRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<FeedTab>("forYou");
  const [posts, setPosts] = useState<PostView[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useFeedAnimations(
    feedRef,
    `${tab}-${posts.map((p) => p.feed_item_id).join(",")}`
  );

  const loadInitial = useCallback(
    async (selectedTab: FeedTab) => {
      setLoading(true);
      try {
        const res = await fetchFeedPage(
          supabase,
          selectedTab,
          profile?.id ?? null,
          null
        );
        setPosts(res.items);
        setNextCursor(res.nextCursor);
      } finally {
        setLoading(false);
      }
    },
    [supabase, profile?.id]
  );

  useEffect(() => {
    void loadInitial(tab);
  }, [tab, loadInitial]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchFeedPage(
        supabase,
        tab,
        profile?.id ?? null,
        nextCursor
      );
      setPosts((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <div className="card-slot welcome-feed-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              {profile
                ? `Oi, ${profile.display_name}! Que bom te ver`
                : "Bem-vinda ao mimi"}{" "}
              <CloudIcon size={20} />
            </h1>
            <p>Seu cantinho favorito da internet para florescer e compartilhar.</p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <FlowerIcon size={22} />
            </div>
          </div>
        </div>
      </div>

      <div className="feed-top-stack">
        <Composer onPublished={() => loadInitial(tab)} />

        <div className="feed-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "forYou"}
            className={`feed-tab ${tab === "forYou" ? "active" : ""}`}
            onClick={() => setTab("forYou")}
          >
            Para você
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "following"}
            className={`feed-tab ${tab === "following" ? "active" : ""}`}
            onClick={() => setTab("following")}
          >
            Seguindo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "latest"}
            className={`feed-tab ${tab === "latest" ? "active" : ""}`}
            onClick={() => setTab("latest")}
          >
            Recentes
          </button>
        </div>
      </div>

      <div ref={feedRef}>
        {loading ? (
          <div className="card empty">
            <span>
              <CloudIcon size={32} />
            </span>
            Carregando cantinhos...
          </div>
        ) : tab === "following" && !profile ? (
          <div className="card empty">
            <span>
              <SproutIcon size={32} />
            </span>
            Entre na sua conta para acompanhar os blogs que você segue.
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
        ) : posts.length === 0 ? (
          <div className="card empty">
            <span>
              <FlowerIcon size={32} />
            </span>
            {tab === "following"
              ? "Siga alguns blogs para ver novidades por aqui!"
              : "Ainda não há posts por aqui. Que tal inaugurar o feed?"}
          </div>
        ) : (
          <>
            {posts.map((post) => (
              <PostCard
                key={post.feed_item_id}
                post={post}
                onMutate={(updated) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.id === updated.id ? { ...updated, feed_item_id: p.feed_item_id, reposted_by: p.reposted_by } : p))
                  )
                }
                onRemoveFromView={(postId, authorId) =>
                  setPosts((prev) =>
                    prev.filter((p) =>
                      authorId ? p.author_id !== authorId : p.id !== postId
                    )
                  )
                }
              />
            ))}

            {nextCursor && (
              <div style={{ textAlign: "center", marginBottom: 22 }}>
                <button
                  type="button"
                  className="soft-btn inline-icon-text"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {loadingMore ? (
                    "Carregando..."
                  ) : (
                    <>
                      Carregar mais <FlowerIcon size={14} />
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
