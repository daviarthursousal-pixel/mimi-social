"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL } from "@/lib/format";
import { fetchExploreData, fetchSidebarDiscovery } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useFeedAnimations } from "@/components/SpatialScene";
import { PostCard } from "@/components/PostCard";
import {
  CompassIcon,
  FlowerIcon,
  SearchIcon,
  SparkleIcon,
} from "@/components/MimiIcons";
import type { PostView, RecommendedProfile, TrendingTag } from "@/types/database";

export function ExploreView() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get("q")?.trim() ?? "";

  const { profile, openAuthModal, showToast } = useMimi();
  const containerRef = useRef<HTMLDivElement>(null);

  const [trending, setTrending] = useState<TrendingTag[]>([]);
  const [users, setUsers] = useState<RecommendedProfile[]>([]);
  const [posts, setPosts] = useState<PostView[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useFeedAnimations(
    containerRef,
    `explore-${q}-${posts.map((p) => p.id).join(",")}`
  );

  const loadExplore = useCallback(async () => {
    setLoading(true);
    try {
      const [exploreRes, discRes] = await Promise.all([
        fetchExploreData(supabase, profile?.id ?? null, q, null),
        fetchSidebarDiscovery(supabase),
      ]);
      setUsers(exploreRes.users);
      setPosts(exploreRes.posts);
      setNextCursor(exploreRes.nextCursor);
      setTrending(discRes.trending);
    } finally {
      setLoading(false);
    }
  }, [supabase, profile?.id, q]);

  useEffect(() => {
    void loadExplore();
  }, [loadExplore]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchExploreData(
        supabase,
        profile?.id ?? null,
        q,
        nextCursor
      );
      setPosts((prev) => [...prev, ...res.posts]);
      setNextCursor(res.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleFollowUser(target: RecommendedProfile) {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    const nextFollowing = !target.is_following;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === target.id ? { ...u, is_following: nextFollowing } : u
      )
    );

    if (nextFollowing) {
      const { error } = await supabase.from("follows").insert({
        follower_id: profile.id,
        following_id: target.id,
      });
      if (error) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.id ? { ...u, is_following: false } : u
          )
        );
        showToast("Não foi possível seguir agora.");
      } else {
        showToast("Novo blog seguido!");
      }
    } else {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", profile.id)
        .eq("following_id", target.id);
      if (error) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.id ? { ...u, is_following: true } : u
          )
        );
      } else {
        showToast("Blog removido da lista");
      }
    }
  }

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="welcome spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              Explore com carinho <CompassIcon size={21} />
            </h1>
            <p>
              Ideias bonitas, pessoas reais e novas tags para descobrir na
              comunidade.
            </p>
          </div>
          <div className="welcome-iso" aria-hidden="true">
            <div className="iso-layer l1" />
            <div className="iso-layer l2" />
            <div className="iso-layer l3">
              <CompassIcon size={22} />
            </div>
          </div>
        </div>
      </div>

      <div className="card-slot">
        <div
          className="card spatial-card"
          style={{ padding: 18, margin: "0 0 18px" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 10,
            }}
          >
            <h3 style={{ margin: 0 }}>Em alta na comunidade</h3>
            {q && (
              <button
                type="button"
                className="soft-btn"
                style={{ padding: "6px 10px", fontSize: 11 }}
                onClick={() => router.push("/explorar")}
              >
                Limpar filtro ({q}) ✕
              </button>
            )}
          </div>

          {trending.length > 0 ? (
            <div className="iso-topics-stage">
              <div className="iso-topics-grid">
                {trending.map((item) => (
                  <Link
                    key={item.tag}
                    href={`/explorar?q=${encodeURIComponent("#" + item.tag)}`}
                    className="iso-topic-tile"
                  >
                    #{item.tag}
                    <span>
                      {item.post_count}{" "}
                      {item.post_count === 1 ? "post" : "posts"}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
              Nenhuma #hashtag em alta ainda — publique o primeiro post com
              hashtags para inaugurar esta vitrine 3D <SparkleIcon size={13} />
            </p>
          )}
        </div>
      </div>

      {users.length > 0 && (
        <div className="card-slot">
          <div
            className="card spatial-card"
            style={{ padding: 18, margin: "0 0 18px" }}
          >
            <h3 className="right-title" style={{ marginBottom: 8 }}>
              Pessoas encontradas
            </h3>
            {users.map((u) => (
              <div className="recommend" key={u.id}>
                <Link href={`/u/${u.handle}`}>
                  <img
                    className="avatar"
                    src={u.avatar_url || DEFAULT_AVATAR_URL}
                    alt={u.display_name}
                  />
                </Link>
                <Link href={`/u/${u.handle}`} className="recommend-info">
                  <strong>{u.display_name}</strong>
                  <small>@{u.handle}</small>
                </Link>
                {profile?.id !== u.id && (
                  <button
                    type="button"
                    className={`follow-btn ${u.is_following ? "following" : ""}`}
                    onClick={() => void toggleFollowUser(u)}
                  >
                    {u.is_following ? "Seguindo" : "Seguir"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="card empty">
          <span>
            <SearchIcon size={30} />
          </span>
          Buscando novidades...
        </div>
      ) : posts.length === 0 ? (
        <div className="card empty">
          <span>
            <SearchIcon size={30} />
          </span>
          {q
            ? `Nenhum post encontrado para "${q}".`
            : "Ainda não há posts na comunidade."}
        </div>
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.feed_item_id}
              post={post}
              onMutate={(updated) =>
                setPosts((prev) =>
                  prev.map((p) => (p.id === updated.id ? updated : p))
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
  );
}
