"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchSavedPosts } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useFeedAnimations } from "@/components/SpatialScene";
import { PostCard } from "@/components/PostCard";
import {
  CloudIcon,
  FlowerIcon,
  HeartIcon,
  SparkleIcon,
} from "@/components/MimiIcons";
import type { PostView } from "@/types/database";

export function SavedView() {
  const supabase = useMemo(() => createClient(), []);
  const { profile, authLoading, openAuthModal } = useMimi();
  const containerRef = useRef<HTMLDivElement>(null);

  const [posts, setPosts] = useState<PostView[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useFeedAnimations(
    containerRef,
    `saved-${posts.map((p) => p.id).join(",")}`
  );

  const loadSaved = useCallback(async () => {
    if (!profile) {
      setPosts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetchSavedPosts(supabase, profile.id, null);
      setPosts(res.items);
      setNextCursor(res.nextCursor);
    } finally {
      setLoading(false);
    }
  }, [supabase, profile]);

  useEffect(() => {
    if (!authLoading) void loadSaved();
  }, [authLoading, loadSaved]);

  async function loadMore() {
    if (!profile || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchSavedPosts(supabase, profile.id, nextCursor);
      setPosts((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              Seus posts salvos <HeartIcon size={20} filled />
            </h1>
            <p>Um lugarzinho para guardar coisas que você ama.</p>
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
          Entre na sua conta para ver seus posts salvos.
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
          Carregando salvos...
        </div>
      ) : posts.length === 0 ? (
        <div className="card empty">
          <span>
            <HeartIcon size={30} filled />
          </span>
          Seus posts favoritos vão aparecer aqui.
        </div>
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.feed_item_id}
              post={post}
              onMutate={(updated) => {
                if (!updated.saved_by_me) {
                  setPosts((prev) => prev.filter((p) => p.id !== updated.id));
                } else {
                  setPosts((prev) =>
                    prev.map((p) => (p.id === updated.id ? updated : p))
                  );
                }
              }}
              onRemoveFromView={(postId) =>
                setPosts((prev) => prev.filter((p) => p.id !== postId))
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
  );
}
