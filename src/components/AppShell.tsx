"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL } from "@/lib/format";
import { fetchSidebarDiscovery } from "@/lib/feed-data";
import {
  BG_PATTERN_OPTIONS,
  DARK_GRADIENT_PRESETS,
  LIGHT_GRADIENT_PRESETS,
  useMimi,
} from "@/components/MimiContext";
import { useSpatialTilt } from "@/components/SpatialScene";
import {
  BookmarkIcon,
  CloudIcon,
  CompactLayoutIcon,
  EnvelopeIcon,
  FlowerIcon,
  HeartIcon,
  HomeIcon,
  LogoutIcon,
  MoonIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
  RibbonBowIcon,
  SearchIcon,
  SparkleIcon,
  SproutIcon,
  SunIcon,
  UserIcon,
} from "@/components/MimiIcons";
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
    theme,
    toggleTheme,
    setThemeMode,
    compactMode,
    toggleCompactMode,
    gradient,
    updateGradient,
    bgPattern,
    updateBgPattern,
    resetGradient,
  } = useMimi();

  const shellRef = useRef<HTMLDivElement>(null);
  const appearanceRef = useRef<HTMLDivElement>(null);
  const compactAppearanceRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [recommended, setRecommended] = useState<RecommendedProfile[]>([]);
  const [trending, setTrending] = useState<TrendingTag[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [compactAppearanceOpen, setCompactAppearanceOpen] = useState(false);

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

  useEffect(() => {
    if (!appearanceOpen && !compactAppearanceOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        appearanceOpen &&
        appearanceRef.current &&
        !appearanceRef.current.contains(target)
      ) {
        setAppearanceOpen(false);
      }
      if (
        compactAppearanceOpen &&
        compactAppearanceRef.current &&
        !compactAppearanceRef.current.contains(target)
      ) {
        setCompactAppearanceOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAppearanceOpen(false);
        setCompactAppearanceOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [appearanceOpen, compactAppearanceOpen]);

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
        showToast("Novo blog seguido!");
      }
    }
  }

  const profileHref = profile ? `/u/${profile.handle}` : "/perfil";
  const presets =
    theme === "dark" ? DARK_GRADIENT_PRESETS : LIGHT_GRADIENT_PRESETS;

  function renderAppearancePopover(extraClass = "") {
    return (
      <div
        className={`appearance-popover ${extraClass}`}
        role="dialog"
        aria-label="Aparência e fundo"
      >
        <div className="appearance-head">
          <strong>Aparência e fundo</strong>
          <div className="theme-seg">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              onClick={() => setThemeMode("light")}
            >
              <SunIcon size={13} /> Claro
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              onClick={() => setThemeMode("dark")}
            >
              <MoonIcon size={13} /> Escuro
            </button>
          </div>
        </div>

        <button
          type="button"
          className={`compact-mode-card ${compactMode ? "active" : ""}`}
          aria-pressed={compactMode}
          onClick={toggleCompactMode}
        >
          <span className="compact-mode-lead">
            <span className="compact-mode-badge">
              <CompactLayoutIcon size={15} />
            </span>
            <span className="compact-mode-copy">
              <strong>Modo compacto</strong>
              <span>Estilo X, limpo e sem 3D</span>
            </span>
          </span>
          <span
            className={`compact-switch ${compactMode ? "active" : ""}`}
            aria-hidden="true"
          >
            <span className="compact-switch-thumb" />
          </span>
        </button>

        <div className="appearance-label-row">
          <span className="appearance-label">Gradientes</span>
          <span className="appearance-active-name">{gradient.label}</span>
        </div>
        <div className="preset-swatch-grid">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset-swatch-btn ${
                gradient.id === preset.id ? "active" : ""
              }`}
              onClick={() => updateGradient(preset)}
              title={preset.label}
              aria-label={preset.label}
              aria-pressed={gradient.id === preset.id}
            >
              <span
                className="preset-swatch-fill"
                style={{
                  background: `linear-gradient(${preset.angle}deg, ${preset.grad1}, ${preset.grad2}, ${preset.grad3})`,
                }}
              />
            </button>
          ))}
        </div>

        <div className="appearance-label">Padronagem</div>
        <div className="pattern-grid">
          {BG_PATTERN_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`pattern-chip ${bgPattern === opt.id ? "active" : ""}`}
              aria-pressed={bgPattern === opt.id}
              onClick={() => updateBgPattern(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="appearance-label">Cores</div>
        <div className="color-pickers-row">
          <label className="color-pill">
            <span
              className="color-dot-preview"
              style={{ background: gradient.grad1 }}
              aria-hidden="true"
            />
            <span>Cor 1</span>
            <input
              type="color"
              aria-label="Cor 1 do degradê"
              value={gradient.grad1}
              onChange={(e) =>
                updateGradient({
                  ...gradient,
                  id: "personalizado",
                  label: "Personalizado",
                  grad1: e.target.value,
                })
              }
            />
          </label>
          <label className="color-pill">
            <span
              className="color-dot-preview"
              style={{ background: gradient.grad2 }}
              aria-hidden="true"
            />
            <span>Cor 2</span>
            <input
              type="color"
              aria-label="Cor 2 do degradê"
              value={gradient.grad2}
              onChange={(e) =>
                updateGradient({
                  ...gradient,
                  id: "personalizado",
                  label: "Personalizado",
                  grad2: e.target.value,
                })
              }
            />
          </label>
          <label className="color-pill">
            <span
              className="color-dot-preview"
              style={{ background: gradient.grad3 }}
              aria-hidden="true"
            />
            <span>Cor 3</span>
            <input
              type="color"
              aria-label="Cor 3 do degradê"
              value={gradient.grad3}
              onChange={(e) =>
                updateGradient({
                  ...gradient,
                  id: "personalizado",
                  label: "Personalizado",
                  grad3: e.target.value,
                })
              }
            />
          </label>
        </div>

        <div className="angle-row">
          <div className="appearance-label-row">
            <span>Ângulo</span>
            <span className="appearance-active-name">{gradient.angle}°</span>
          </div>
          <input
            type="range"
            aria-label="Ângulo do degradê"
            min={0}
            max={360}
            value={gradient.angle}
            onChange={(e) =>
              updateGradient({
                ...gradient,
                id: "personalizado",
                label: "Personalizado",
                angle: Number(e.target.value),
              })
            }
          />
        </div>

        <button
          type="button"
          className="soft-btn"
          style={{ width: "100%", fontSize: 12, padding: "8px 12px" }}
          onClick={resetGradient}
        >
          Restaurar padrão
        </button>
      </div>
    );
  }

  return (
    <div className="app" ref={shellRef}>
      <div className="topbar-sticky">
        <header className="topbar">
          <div className="top-inner">
            <Link className="brand" href="/">
              <span className="brand-mark">
                <RibbonBowIcon size={20} />
              </span>
              mimi
            </Link>

            <form className="search" onSubmit={handleSearchSubmit}>
              <span className="search-icon" aria-hidden="true">
                <SearchIcon size={16} />
              </span>
              <input
                id="searchInput"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Procure por pessoas, tags e blogs..."
                aria-label="Buscar"
              />
            </form>

            <div className="top-actions" ref={appearanceRef}>
              <Link
                href="/mensagens"
                className="icon-btn dm-top-btn"
                title="Mensagens privadas"
                aria-label="Mensagens"
              >
                <EnvelopeIcon size={17} />
                {unreadDmCount > 0 && (
                  <span className="notif-badge">
                    {unreadDmCount > 99 ? "99+" : unreadDmCount}
                  </span>
                )}
              </Link>

              <Link
                href="/notificacoes"
                className="icon-btn notif-top-btn"
                title="Notificações"
                aria-label="Notificações"
              >
                <HeartIcon size={17} />
                {unreadCount > 0 && (
                  <span className="notif-badge">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>

              <button
                type="button"
                className={`icon-btn compact-top-btn ${compactMode ? "active" : ""}`}
                title={
                  compactMode
                    ? "Desativar modo compacto (voltar layout completo)"
                    : "Ativar modo compacto (layout limpo estilo X)"
                }
                aria-label="Alternar modo compacto"
                aria-pressed={compactMode}
                onClick={toggleCompactMode}
              >
                <CompactLayoutIcon size={17} />
              </button>

              <button
                type="button"
                className="icon-btn"
                title={
                  theme === "dark"
                    ? "Mudar para tema claro"
                    : "Mudar para tema escuro"
                }
                aria-label="Alternar tema claro ou escuro"
                onClick={toggleTheme}
              >
                {theme === "dark" ? <SunIcon size={17} /> : <MoonIcon size={17} />}
              </button>

              <div className="appearance-wrap">
                <button
                  type="button"
                  className={`icon-btn ${appearanceOpen ? "active" : ""}`}
                  title="Personalizar degradê do fundo"
                  aria-label="Personalizar degradê do fundo"
                  aria-expanded={appearanceOpen}
                  onClick={() => setAppearanceOpen((v) => !v)}
                >
                  <PaletteIcon size={17} />
                </button>

                {appearanceOpen && renderAppearancePopover()}
              </div>

              <button
                type="button"
                className="icon-btn compose-top-btn"
                title="Criar post"
                aria-label="Criar post"
                onClick={handleFocusComposer}
              >
                <PlusIcon size={17} />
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
        <div className="lace-trim-wrap" aria-hidden="true">
          <div className="lace-trim" />
        </div>
      </div>

      <div className="layout">
        <aside className="left-col">
          <div className="card-slot left-nav-slot">
            <div className="side-card spatial-card">
              <div className="compact-brand-row">
                <Link className="brand" href="/">
                  <span className="brand-mark">
                    <RibbonBowIcon size={20} />
                  </span>
                  mimi
                </Link>
              </div>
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
                    <span className="inline-icon-text visitor-sublabel">
                      Modo leitura <CloudIcon size={13} />
                    </span>
                  </div>
                </div>
              )}

              <nav className="nav-list" aria-label="Navegação principal">
                <Link
                  href="/"
                  className={`nav-item ${pathname === "/" ? "active" : ""}`}
                >
                  <span className="nav-icon">
                    <HomeIcon size={16} />
                  </span>
                  Início
                </Link>
                <Link
                  href="/explorar"
                  className={`nav-item ${
                    pathname.startsWith("/explorar") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">
                    <SearchIcon size={16} />
                  </span>
                  Explorar
                </Link>
                <Link
                  href="/mensagens"
                  className={`nav-item ${
                    pathname.startsWith("/mensagens") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">
                    <EnvelopeIcon size={16} />
                  </span>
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
                  <span className="nav-icon">
                    <HeartIcon size={16} />
                  </span>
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
                    <span className="nav-icon">
                      <UserIcon size={16} />
                    </span>
                    Meu perfil
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="nav-item"
                    onClick={() => openAuthModal("login")}
                  >
                    <span className="nav-icon">
                      <UserIcon size={16} />
                    </span>
                    Entrar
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
                  <span className="nav-icon">
                    <BookmarkIcon size={16} />
                  </span>
                  Salvos
                </Link>
                <Link
                  href="/rascunhos"
                  className={`nav-item ${
                    pathname.startsWith("/rascunhos") ? "active" : ""
                  }`}
                >
                  <span className="nav-icon">
                    <PencilIcon size={16} />
                  </span>
                  Rascunhos
                </Link>
                {profile && (
                  <button
                    type="button"
                    className="nav-item"
                    onClick={() => void signOut()}
                  >
                    <span className="nav-icon">
                      <LogoutIcon size={16} />
                    </span>
                    Sair
                  </button>
                )}
              </nav>

              <div className="compact-rail-extras" ref={compactAppearanceRef}>
                <button
                  type="button"
                  className="nav-item"
                  onClick={toggleTheme}
                >
                  <span className="nav-icon">
                    {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
                  </span>
                  {theme === "dark" ? "Tema claro" : "Tema escuro"}
                </button>

                <div className="compact-appearance-wrap">
                  <button
                    type="button"
                    className={`nav-item ${compactAppearanceOpen ? "active" : ""}`}
                    aria-expanded={compactAppearanceOpen}
                    onClick={() => setCompactAppearanceOpen((v) => !v)}
                  >
                    <span className="nav-icon">
                      <PaletteIcon size={16} />
                    </span>
                    Aparência
                  </button>
                  {compactAppearanceOpen &&
                    renderAppearancePopover("compact-appearance-popover")}
                </div>

                <button
                  type="button"
                  className="nav-item"
                  onClick={toggleCompactMode}
                >
                  <span className="nav-icon">
                    <CompactLayoutIcon size={16} />
                  </span>
                  Modo completo
                </button>

                <button
                  type="button"
                  className="primary-btn compact-post-cta inline-icon-text"
                  onClick={handleFocusComposer}
                >
                  <SparkleIcon size={15} /> Postar
                </button>
              </div>
            </div>
          </div>

          <div className="card-slot side-note-slot">
            <div className="side-card spatial-card">
              <div className="side-label" style={{ marginTop: 0 }}>
                Seu cantinho
              </div>
              <div className="side-note-copy">
                <span className="inline-icon-text">
                  Feito com carinho e um pouquinho de glitter.{" "}
                  <HeartIcon size={13} filled />
                </span>
                <br />
                <span style={{ fontSize: 10 }}>mimi social · v1.2</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="main-col" id="mainContent">
          {children}
        </main>

        <aside className="right-col">
          <form className="search compact-right-search" onSubmit={handleSearchSubmit}>
            <span className="search-icon" aria-hidden="true">
              <SearchIcon size={16} />
            </span>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar no mimi..."
              aria-label="Buscar no mimi"
            />
          </form>

          <div className="card-slot">
            <div className="side-card spatial-card">
              <h3 className="right-title inline-icon-text">
                Pessoas que você pode gostar <FlowerIcon size={16} />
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
                    className="tool-btn right-discover-more"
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
                <p
                  className="inline-icon-text"
                  style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}
                >
                  <span>
                    Novas pessoas reais aparecerão aqui conforme a comunidade
                    crescer <SproutIcon size={15} />
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="card-slot">
            <div className="side-card spatial-card">
              <h3 className="right-title inline-icon-text">
                Tags fofinhas <SparkleIcon size={15} />
              </h3>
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
                  Use #hashtags nos seus posts para inaugurarem os tópicos{" "}
                  <SparkleIcon size={13} />
                </p>
              )}
            </div>
          </div>

          <div className="footer">
            <Link href="/sobre">Sobre</Link> ·{" "}
            <Link href="/diretrizes">Diretrizes</Link> ·{" "}
            <Link href="/privacidade">Privacidade</Link> ·{" "}
            <Link href="/termos">Termos</Link>
            <br />© {new Date().getFullYear()} mimi — um lugar para florescer{" "}
            <FlowerIcon size={12} />
          </div>
        </aside>
      </div>

      <nav className="mobile-nav" aria-label="Navegação móvel">
        <Link href="/" className={pathname === "/" ? "active" : ""} aria-label="Início">
          <HomeIcon size={19} />
        </Link>
        <Link
          href="/explorar"
          className={pathname.startsWith("/explorar") ? "active" : ""}
          aria-label="Explorar"
        >
          <SearchIcon size={19} />
        </Link>
        <button type="button" aria-label="Criar post" onClick={handleFocusComposer}>
          <PlusIcon size={19} />
        </button>
        <Link
          href="/mensagens"
          className={pathname.startsWith("/mensagens") ? "active" : ""}
          aria-label="Mensagens"
        >
          <EnvelopeIcon size={19} />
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
          <HeartIcon size={19} />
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
          <UserIcon size={19} />
        </Link>
      </nav>
    </div>
  );
}
