"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL } from "@/lib/format";
import { fetchSidebarDiscovery } from "@/lib/feed-data";
import { useMimi } from "@/components/MimiContext";
import { useSpatialTilt } from "@/components/SpatialScene";
import type { RecommendedProfile, TrendingTag } from "@/types/database";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const {
    profile,
    unreadCount,
    unreadDmCount,
    openAuthModal,
    showToast,
    signOut,
  } = useMimi();

  const shellRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [recommended, setRecommended] = useState<RecommendedProfile[]>([]);
  const [trending, setTrending] = useState<TrendingTag[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  useSpatialTilt(shellRef, [recommended.length, trending.length, profile?.id]);

  const loadDiscovery = useCallback(async () => {
    try {
      const data = await fetchSidebarDiscovery(supabase);
      setRecommended(data.recommended);
      setTrending(data.trending);
    } catch {
      // Ignore if env not yet configured
    }
  }, [supabase]);

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery, profile?.id]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    router.push(q ? `/explorar?q=${encodeURIComponent(q)}` : "/explorar");
  }

  function handleFocusComposer() {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    if (pathname !== "/") {
      router.push("/?compose=1");
      return;
    }
    const el = document.getElementById("postInput");
    el?.focus();
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function toggleFollowRecommendation(target: RecommendedProfile) {
    if (!profile) {
      openAuthModal("login");
      return;
    }
    const currentlyFollowing = Boolean(followingMap[target.id]);
    setFollowingMap((prev) => ({ ...prev, [target.id]: !currentlyFollowing }));

    if (currentlyFollowing) {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", profile.id)
        .eq("following_id", target.id);
      if (error) {
        setFollowingMap((prev) => ({ ...prev, [target.id]: true }));
        showToast("Não foi possível deixar de seguir.");
      } else {
        showToast("Blog removido da lista");
      }
    } else {
      const { error } = await supabase.from("follows").insert({
        follower_id: profile.id,
        following_id: target.id,
      });
      if (error) {
        setFollowingMap((prev) => ({ ...prev, [target.id]: false }));
        showToast("Não foi possível seguir agora.");
      } else {
        showToast("Novo blog seguido! 🌸");
      }
    }
  }

  const profileHref = profile ? `/u/${profile.handle}` : "/perfil";

  return (
    <div className="app" ref={shellRef}>
      <header className="topbar">
        <div className="top-inner">
          <Link className="brand" href="/">
            <span className="brand-mark">୨୧</span>
            mimi
          </Link>

          <form className="search" onSubmit={handleSearchSubmit}>
            <input
              id="searchInput"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Procure por pessoas, tags e blogs..."
              aria-label="Buscar"
            />
          </form>

          <div className="top-actions">
            <Link
              href="/mensagens"
              className="icon-btn"
              title="Mensagens privadas"
              aria-label="Mensagens"
            >
              ✉
              {unreadDmCount > 0 && (
                <span className="notif-badge">
                  {unreadDmCount > 99 ? "99+" : unreadDmCount}
                </span>
              )}
            </Link>

            <Link
              href="/notificacoes"
              className="icon-btn"
              title="Notificações"
              aria-label="Notificações"
            >
              ♡
              {unreadCount > 0 && (
                <span className="notif-badge">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              className="icon-btn"
              title="Criar post"
              aria-label="Criar post"
              onClick={handleFocusComposer}
            >
              ＋
            </button>

            {profile ? (
              <Link
                href={profileHref}
                title={`Perfil de ${profile.display_name}`}
                aria-label="Meu perfil"
              >
                <img
                  className="avatar"
                  src={profile.avatar_url || DEFAULT_AVATAR_URL}
                  alt={profile.display_name}
                />
              </Link>
            ) : (
              <button
                type="button"
                className="primary-btn"
                style={{ padding: "8px 14px", fontSize: 12 }}
                onClick={() => openAuthModal("login")}
              >
                Entrar
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="layout">
        <aside className="left-col">
          <div className="card-slot">
            <div className="side-card spatial-card">
              {profile ? (
                <Link href={profileHref} className="tiny-profile">
                  <img
                    className="avatar"
                    src={profile.avatar_url || DEFAULT_AVATAR_URL}
                    alt={profile.display_name}
                  />
                  <div style={{ minWidth: 0 }}>
                    <strong
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {profile.display_name}
                    </strong>
                    <span>
                      @{profile.handle} <i className="online-dot" />
                    </span>
                  </div>
                </Link>
              ) : (
                <div className="tiny-profile">
                  <img
                    className="avatar"
                    src={DEFAULT_AVATAR_URL}
                    alt="Visitante"
                  />
                  <div>
                    <strong>Visitante</strong>
                    <span>Modo leitura ☁️</span>
                  </div>
                </div>
              )}

              <nav className="nav-list" aria-label="Navegação principal">
                <Link
                  href="/"
                  className={`nav-item ${pathname === "/" ? "active" : ""}`}
                >
                  <span className="nav-icon">⌂</span>Início
                </Link>
                <Link
                  href="/explorar"
                  className={`nav-item ${
                    pathname.startsWith("/explorar") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">⌕</span>Explorar
                </Link>
                <Link
                  href="/mensagens"
                  className={`nav-item ${
                    pathname.startsWith("/mensagens") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">✉</span>
                  Mensagens
                  {unreadDmCount > 0 && (
                    <span className="nav-badge">
                      {unreadDmCount > 99 ? "99+" : unreadDmCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/notificacoes"
                  className={`nav-item ${
                    pathname.startsWith("/notificacoes") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">♡</span>
                  Notificações
                  {unreadCount > 0 && (
                    <span className="nav-badge">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </Link>
                {profile ? (
                  <Link
                    href={profileHref}
                    className={`nav-item ${
                      pathname === profileHref || pathname === "/perfil"
                        ? "active"
                        : ""
                    }`}
                  >
                    <span className="nav-icon">☺</span>Meu perfil
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="nav-item"
                    onClick={() => openAuthModal("login")}
                  >
                    <span className="nav-icon">☺</span>Entrar / Criar conta
                  </button>
                )}
              </nav>

              <div className="side-label">Sua biblioteca</div>
              <nav className="nav-list" aria-label="Biblioteca">
                <Link
                  href="/salvos"
                  className={`nav-item ${
                    pathname.startsWith("/salvos") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">♧</span>Salvos
                </Link>
                <Link
                  href="/rascunhos"
                  className={`nav-item ${
                    pathname.startsWith("/rascunhos") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">✎</span>Rascunhos
                </Link>
                {profile && (
                  <button
                    type="button"
                    className="nav-item"
                    onClick={() => void signOut()}
                  >
                    <span className="nav-icon">↪</span>Sair
                  </button>
                )}
              </nav>
            </div>
          </div>

          <div className="card-slot">
            <div className="side-card spatial-card">
              <div className="side-label" style={{ marginTop: 0 }}>
                Seu cantinho
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "#9c8d98",
                  lineHeight: 1.7,
                }}
              >
                Feito com carinho e um pouquinho de glitter.{" "}
                <span style={{ color: "#e98bb2" }}>♡</span>
                <br />
                <span style={{ fontSize: 10 }}>mimi social · v1.0</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="main-col" id="mainContent">
          {children}
        </main>

        <aside className="right-col">
          <div className="card-slot">
            <div className="side-card spatial-card">
              <h3 className="right-title">
                Pessoas que você pode gostar{" "}
                <span style={{ color: "#eda1be" }}>✿</span>
              </h3>
              {recommended.length > 0 ? (
                <>
                  {recommended.map((person) => {
                    const isFollowing = Boolean(followingMap[person.id]);
                    return (
                      <div className="recommend" key={person.id}>
                        <Link href={`/u/${person.handle}`}>
                          <img
                            className="avatar"
                            src={person.avatar_url || DEFAULT_AVATAR_URL}
                            alt={person.display_name}
                          />
                        </Link>
                        <Link
                          href={`/u/${person.handle}`}
                          className="recommend-info"
                        >
                          <strong>{person.display_name}</strong>
                          <small>@{person.handle}</small>
                        </Link>
                        <button
                          type="button"
                          className={`follow-btn ${
                            isFollowing ? "following" : ""
                          }`}
                          onClick={() => void toggleFollowRecommendation(person)}
                        >
                          {isFollowing ? "Seguindo" : "Seguir"}
                        </button>
                      </div>
                    );
                  })}
                  <Link
                    href="/explorar"
                    className="tool-btn"
                    style={{
                      display: "block",
                      textAlign: "center",
                      width: "100%",
                      marginTop: 10,
                    }}
                  >
                    Descobrir mais →
                  </Link>
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                  Novas pessoas reais aparecerão aqui conforme a comunidade
                  crescer 🌱
                </p>
              )}
            </div>
          </div>

          <div className="card-slot">
            <div className="side-card spatial-card">
              <h3 className="right-title">Tags fofinhas</h3>
              {trending.length > 0 ? (
                <div className="topics">
                  {trending.map((t) => (
                    <Link
                      key={t.tag}
                      href={`/explorar?q=${encodeURIComponent("#" + t.tag)}`}
                      className="topic"
                    >
                      #{t.tag}
                    </Link>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                  Use #hashtags nos seus posts para inaugurarem os tópicos ✨
                </p>
              )}
            </div>
          </div>

          <div className="footer">
            <Link href="/sobre">Sobre</Link> ·{" "}
            <Link href="/diretrizes">Diretrizes</Link> ·{" "}
            <Link href="/privacidade">Privacidade</Link> ·{" "}
            <Link href="/termos">Termos</Link>
            <br />© {new Date().getFullYear()} mimi — um lugar para florescer 🌷
          </div>
        </aside>
      </div>

      <nav className="mobile-nav" aria-label="Navegação móvel">
        <Link href="/" className={pathname === "/" ? "active" : ""} aria-label="Início">
          ⌂
        </Link>
        <Link
          href="/explorar"
          className={pathname.startsWith("/explorar") ? "active" : ""}
          aria-label="Explorar"
        >
          ⌕
        </Link>
        <button type="button" aria-label="Criar post" onClick={handleFocusComposer}>
          ＋
        </button>
        <Link
          href="/mensagens"
          className={pathname.startsWith("/mensagens") ? "active" : ""}
          aria-label="Mensagens"
        >
          ✉
          {unreadDmCount > 0 && (
            <span className="notif-badge" style={{ top: -2, right: 2 }}>
              {unreadDmCount > 9 ? "9+" : unreadDmCount}
            </span>
          )}
        </Link>
        <Link
          href="/notificacoes"
          className={pathname.startsWith("/notificacoes") ? "active" : ""}
          aria-label="Notificações"
        >
          ♡
          {unreadCount > 0 && (
            <span className="notif-badge" style={{ top: -2, right: 2 }}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Link>
        <Link
          href={profileHref}
          className={
            pathname === profileHref || pathname === "/perfil" ? "active" : ""
          }
          aria-label="Meu perfil"
        >
          ☺
        </Link>
      </nav>
    </div>
  );
}
