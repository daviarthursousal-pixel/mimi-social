"use client";

import React, { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { fetchSinglePost } from "@/lib/feed-data";
import { AppShell } from "@/components/AppShell";
import { useMimi } from "@/components/MimiContext";
import { PostCard } from "@/components/PostCard";
import type { PostView } from "@/types/database";

export default function SinglePostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const supabase = useMemo(() => createClient(), []);
  const { profile } = useMimi();

  const [post, setPost] = useState<PostView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSinglePost(supabase, id, profile?.id ?? null)
      .then((item) => {
        if (active) setPost(item);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, profile?.id, supabase]);

  return (
    <AppShell>
      <div className="feed-shell">
        <div className="card" style={{ marginBottom: 14, padding: "12px 16px" }}>
          <Link href="/" className="soft-btn" style={{ padding: "6px 12px", fontSize: 12 }}>
            ← Voltar ao feed
          </Link>
        </div>

        {loading ? (
          <div className="empty-card">Carregando post...</div>
        ) : post ? (
          <PostCard
            post={post}
            onMutate={(updated) => setPost(updated)}
            onRemoveFromView={() => setPost(null)}
          />
        ) : (
          <div className="empty-card">
            <h3>Post não encontrado</h3>
            <p>Ele pode ter sido removido pela pessoa autora.</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
