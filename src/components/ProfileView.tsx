"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_AVATAR_URL,
  isSafeMediaUrl,
  isValidHandle,
  normalizeHandle,
} from "@/lib/format";
import { fetchProfileBundle } from "@/lib/feed-data";
import { uploadMediaFile } from "@/lib/storage";
import { useMimi } from "@/components/MimiContext";
import { useFeedAnimations } from "@/components/SpatialScene";
import { PostCard } from "@/components/PostCard";
import {
  CloudIcon,
  EnvelopeIcon,
  FlowerIcon,
  HeartIcon,
  PencilIcon,
  SproutIcon,
} from "@/components/MimiIcons";
import type { PostView, Profile, ProfileStats } from "@/types/database";

export function ProfileView({ handle }: { handle: string }) {
  const supabase = useMemo(() => createClient(), []);
  const {
    profile: viewer,
    openAuthModal,
    refreshProfile,
    showToast,
  } = useMimi();

  const containerRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<Profile | null>(null);
  const [stats, setStats] = useState<ProfileStats>({
    posts_count: 0,
    followers_count: 0,
    following_count: 0,
    likes_received_count: 0,
  });
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [posts, setPosts] = useState<PostView[]>([]);
  const [reposts, setReposts] = useState<PostView[]>([]);
  const [tab, setTab] = useState<"posts" | "reposts">("posts");
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editHandle, setEditHandle] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [editCoverUrl, setEditCoverUrl] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<"avatar" | "cover" | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  const activeList = tab === "posts" ? posts : reposts;

  useFeedAnimations(
    containerRef,
    `${handle}-${tab}-${activeList.map((p) => p.feed_item_id).join(",")}`
  );

  const loadBundle = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchProfileBundle(
        supabase,
        handle,
        viewer?.id ?? null
      );
      setTarget(data.profile);
      setStats(data.stats);
      setIsFollowing(data.isFollowing);
      setIsBlocked(data.isBlocked);
      setPosts(data.posts);
      setReposts(data.reposts);
    } finally {
      setLoading(false);
    }
  }, [supabase, handle, viewer?.id]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  const isOwnProfile = Boolean(viewer && target && viewer.id === target.id);

  function openEditor() {
    if (!target) return;
    setEditName(target.display_name);
    setEditHandle(target.handle);
    setEditBio(target.bio);
    setEditAvatarUrl(target.avatar_url);
    setEditCoverUrl(target.cover_url);
    setEditOpen(true);
  }

  async function handleFileUpload(
    field: "avatar" | "cover",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !viewer) return;
    setUploadingField(field);
    try {
      const url = await uploadMediaFile(
        supabase,
        viewer.id,
        field === "avatar" ? "avatars" : "covers",
        file
      );
      if (field === "avatar") setEditAvatarUrl(url);
      else setEditCoverUrl(url);
      showToast("Imagem enviada!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao enviar imagem.");
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!viewer || !target) return;

    const cleanName = editName.trim();
    const cleanHandle = normalizeHandle(editHandle);

    if (!cleanName) {
      showToast("Nome de exibição não pode ficar vazio.");
      return;
    }
    if (!isValidHandle(cleanHandle)) {
      showToast("O @ deve ter 3 a 24 caracteres (a-z, 0-9, . ou _).");
      return;
    }

    setSaving(true);

    if (cleanHandle !== target.handle) {
      const { data: taken } = await supabase
        .from("profiles")
        .select("id")
        .eq("handle", cleanHandle)
        .neq("id", viewer.id)
        .maybeSingle();

      if (taken) {
        setSaving(false);
        showToast(`@${cleanHandle} já está em uso.`);
        return;
      }
    }

    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: cleanName,
        handle: cleanHandle,
        bio: editBio.trim(),
        avatar_url: editAvatarUrl,
        cover_url: editCoverUrl,
      })
      .eq("id", viewer.id);

    setSaving(false);

    if (error) {
      showToast(`Erro ao atualizar perfil: ${error.message}`);
      return;
    }

    setEditOpen(false);
    showToast("Perfil atualizado com carinho");
    await refreshProfile();
    await loadBundle();
  }

  async function toggleFollow() {
    if (!viewer) {
      openAuthModal("login");
      return;
    }
    if (!target || isOwnProfile) return;

    const next = !isFollowing;
    setIsFollowing(next);
    setStats((prev) => ({
      ...prev,
      followers_count: Math.max(0, prev.followers_count + (next ? 1 : -1)),
    }));

    if (next) {
      const { error } = await supabase.from("follows").insert({
        follower_id: viewer.id,
        following_id: target.id,
      });
      if (error) {
        await loadBundle();
        showToast("Erro ao seguir.");
      } else {
        showToast("Novo blog seguido!");
      }
    } else {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", viewer.id)
        .eq("following_id", target.id);
      if (error) {
        await loadBundle();
      } else {
        showToast("Blog removido da lista");
      }
    }
  }

  async function toggleBlock() {
    if (!viewer) {
      openAuthModal("login");
      return;
    }
    if (!target || isOwnProfile) return;

    if (isBlocked) {
      await supabase
        .from("blocks")
        .delete()
        .eq("blocker_id", viewer.id)
        .eq("blocked_id", target.id);
      showToast(`@${target.handle} desbloqueado.`);
      await loadBundle();
    } else {
      await supabase.from("blocks").insert({
        blocker_id: viewer.id,
        blocked_id: target.id,
      });
      showToast(`@${target.handle} bloqueado.`);
      await loadBundle();
    }
  }

  if (loading) {
    return (
      <div className="card empty">
        <span>
          <CloudIcon size={30} />
        </span>
        Carregando perfil...
      </div>
    );
  }

  if (!target) {
    return (
      <div className="card empty">
        <span>
          <FlowerIcon size={30} />
        </span>
        Perfil @{handle} não encontrado.
      </div>
    );
  }

  const coverStyle = isSafeMediaUrl(target.cover_url)
    ? { backgroundImage: `url("${target.cover_url}")` }
    : undefined;

  return (
    <div ref={containerRef}>
      <div className="card-slot">
        <div className="card profile-card spatial-card">
          <div className="profile-cover" style={coverStyle} />
          <div className="profile-main">
            <img
              className="avatar"
              src={target.avatar_url || DEFAULT_AVATAR_URL}
              alt={target.display_name}
            />

            <div className="profile-edit">
              {isOwnProfile ? (
                <button
                  type="button"
                  className="soft-btn inline-icon-text"
                  onClick={openEditor}
                >
                  <PencilIcon size={14} /> Editar perfil
                </button>
              ) : (
                <>
                  {!isBlocked && (
                    viewer ? (
                      <Link
                        href={`/mensagens?para=${encodeURIComponent(target.handle)}`}
                        className="soft-btn inline-icon-text"
                        style={{ padding: "8px 12px", fontSize: 12 }}
                      >
                        <EnvelopeIcon size={14} /> Mensagem
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="soft-btn inline-icon-text"
                        style={{ padding: "8px 12px", fontSize: 12 }}
                        onClick={() => openAuthModal("login")}
                      >
                        <EnvelopeIcon size={14} /> Mensagem
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className={`follow-btn ${isFollowing ? "following" : ""}`}
                    style={{ padding: "8px 14px", fontSize: 12 }}
                    onClick={() => void toggleFollow()}
                  >
                    {isFollowing ? "Seguindo" : "Seguir"}
                  </button>
                  <button
                    type="button"
                    className="soft-btn"
                    style={{ padding: "8px 12px", fontSize: 12 }}
                    onClick={() => void toggleBlock()}
                  >
                    {isBlocked ? "Desbloquear" : "Bloquear"}
                  </button>
                </>
              )}
            </div>

            <h2 style={{ margin: "8px 0 0", fontSize: 20 }}>
              {target.display_name}
            </h2>
            <div style={{ color: "#ae9eaa", fontSize: 12 }}>
              @{target.handle}
            </div>
            <p className="bio">
              {target.bio || (
                <span className="inline-icon-text">
                  Este cantinho ainda está florescendo <SproutIcon size={15} />
                </span>
              )}
            </p>
            <div className="stats">
              <span>
                <b>{stats.posts_count}</b> posts
              </span>
              <span>
                <b>{stats.followers_count}</b> seguidores
              </span>
              <span>
                <b>{stats.following_count}</b> seguindo
              </span>
              <span>
                <b>{stats.likes_received_count}</b> corações
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="feed-tabs">
        <button
          type="button"
          className={`feed-tab ${tab === "posts" ? "active" : ""}`}
          onClick={() => setTab("posts")}
        >
          Posts
        </button>
        <button
          type="button"
          className={`feed-tab ${tab === "reposts" ? "active" : ""}`}
          onClick={() => setTab("reposts")}
        >
          Reposts
        </button>
      </div>

      {isBlocked ? (
        <div className="card empty">
          <span>⊘</span>Você bloqueou @{target.handle}. Desbloqueie para ver
          seus posts.
        </div>
      ) : activeList.length === 0 ? (
        <div className="card empty">
          <span>
            <FlowerIcon size={30} />
          </span>
          {tab === "posts"
            ? "Nenhum post publicado por aqui ainda."
            : "Nenhum repost por aqui ainda."}
        </div>
      ) : (
        activeList.map((post) => (
          <PostCard
            key={post.feed_item_id}
            post={post}
            onMutate={(updated) => {
              setPosts((prev) =>
                prev.map((p) =>
                  p.id === updated.id
                    ? { ...updated, feed_item_id: p.feed_item_id }
                    : p
                )
              );
              setReposts((prev) =>
                prev.map((p) =>
                  p.id === updated.id
                    ? {
                        ...updated,
                        feed_item_id: p.feed_item_id,
                        reposted_by: p.reposted_by,
                      }
                    : p
                )
              );
            }}
            onRemoveFromView={(postId) => {
              setPosts((prev) => prev.filter((p) => p.id !== postId));
              setReposts((prev) => prev.filter((p) => p.id !== postId));
            }}
          />
        ))
      )}

      {editOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditOpen(false);
          }}
        >
          <div className="modal">
            <h2 className="inline-icon-text">
              Deixe seu perfil com a sua cara <FlowerIcon size={18} />
            </h2>
            <p>Seu espaço, suas cores, seu jeitinho.</p>

            <form onSubmit={handleSaveProfile}>
              <label>Foto de perfil</label>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  className="avatar"
                  style={{ width: 54, height: 54 }}
                  src={editAvatarUrl || DEFAULT_AVATAR_URL}
                  alt="Prévia avatar"
                />
                <label
                  className="soft-btn"
                  style={{ margin: 0, cursor: "pointer" }}
                >
                  {uploadingField === "avatar" ? "Enviando..." : "Enviar foto"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    hidden
                    onChange={(e) => void handleFileUpload("avatar", e)}
                  />
                </label>
                {editAvatarUrl && (
                  <button
                    type="button"
                    className="soft-btn"
                    onClick={() => setEditAvatarUrl(null)}
                  >
                    Remover
                  </button>
                )}
              </div>

              <label>Fundo do perfil (capa)</label>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <label
                  className="soft-btn"
                  style={{ margin: 0, cursor: "pointer" }}
                >
                  {uploadingField === "cover" ? "Enviando..." : "Enviar capa"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    hidden
                    onChange={(e) => void handleFileUpload("cover", e)}
                  />
                </label>
                {editCoverUrl && (
                  <button
                    type="button"
                    className="soft-btn"
                    onClick={() => setEditCoverUrl(null)}
                  >
                    Usar degradê pastel
                  </button>
                )}
              </div>

              <label htmlFor="editName">Nome de exibição</label>
              <input
                id="editName"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={50}
              />

              <label htmlFor="editHandle">Nome de usuário (@)</label>
              <input
                id="editHandle"
                value={editHandle}
                onChange={(e) => setEditHandle(e.target.value)}
                maxLength={24}
              />

              <label htmlFor="editBio">Biografia</label>
              <textarea
                id="editBio"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                maxLength={160}
              />

              <div className="modal-buttons">
                <button
                  type="button"
                  className="soft-btn"
                  onClick={() => setEditOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary-btn inline-icon-text"
                  disabled={saving || uploadingField !== null}
                >
                  {saving ? (
                    "Salvando..."
                  ) : (
                    <>
                      Salvar perfil <HeartIcon size={14} filled />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
