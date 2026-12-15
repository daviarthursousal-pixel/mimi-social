"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/client";
import { textMentionsHandle } from "@/lib/format";
import { buildDynamicPaletteVars } from "@/lib/theme-palette";
import type { DraftView, PostView, Profile } from "@/types/database";
import { AuthModal, OnboardingModal } from "@/components/AuthModal";
import { CallProvider } from "@/components/CallContext";

export type ThemeMode = "light" | "dark";

export type BgPattern = "none" | "dots" | "gingham" | "grid" | "sparkles";

export const BG_PATTERN_OPTIONS: Array<{ id: BgPattern; label: string }> = [
  { id: "none", label: "Liso" },
  { id: "dots", label: "Poá" },
  { id: "gingham", label: "Xadrez" },
  { id: "grid", label: "Pontilhado" },
  { id: "sparkles", label: "Estrelinhas" },
];

export interface GradientConfig {
  id: string;
  label: string;
  grad1: string;
  grad2: string;
  grad3: string;
  angle: number;
}

export const LIGHT_GRADIENT_PRESETS: GradientConfig[] = [
  {
    id: "algodao-doce",
    label: "Algodão doce",
    grad1: "#ffe7f2",
    grad2: "#f1eaff",
    grad3: "#e5f9ef",
    angle: 135,
  },
  {
    id: "morango-leite",
    label: "Morango & leite",
    grad1: "#ffd8e8",
    grad2: "#fff4ec",
    grad3: "#ffe6d4",
    angle: 140,
  },
  {
    id: "lavanda-ceu",
    label: "Lavanda & céu",
    grad1: "#e8e2ff",
    grad2: "#eef6ff",
    grad3: "#fbe6f4",
    angle: 125,
  },
  {
    id: "menta-limao",
    label: "Menta suave",
    grad1: "#dff7ec",
    grad2: "#f3f7ff",
    grad3: "#fff3da",
    angle: 150,
  },
];

export const DARK_GRADIENT_PRESETS: GradientConfig[] = [
  {
    id: "noite-rosa",
    label: "Noite rosa",
    grad1: "#1a111c",
    grad2: "#24162c",
    grad3: "#141d26",
    angle: 135,
  },
  {
    id: "ameixa-veludo",
    label: "Ameixa & veludo",
    grad1: "#18101c",
    grad2: "#2d1629",
    grad3: "#1b142c",
    angle: 145,
  },
  {
    id: "ceu-meia-noite",
    label: "Céu meia-noite",
    grad1: "#0f1421",
    grad2: "#1b1930",
    grad3: "#251828",
    angle: 130,
  },
  {
    id: "floresta-noturna",
    label: "Floresta noturna",
    grad1: "#0f1918",
    grad2: "#181e2c",
    grad3: "#231626",
    angle: 150,
  },
];

interface MimiContextValue {
  profile: Profile | null;
  authLoading: boolean;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  unreadDmCount: number;
  refreshUnreadDmCount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  openAuthModal: (tab?: "login" | "signup") => void;
  closeAuthModal: () => void;
  showToast: (msg: string) => void;
  openLightbox: (url: string) => void;
  pendingDraft: DraftView | null;
  setPendingDraft: (draft: DraftView | null) => void;
  quotingPost: PostView | null;
  setQuotingPost: (post: PostView | null) => void;
  signOut: () => Promise<void>;
  compactMode: boolean;
  setCompactMode: (enabled: boolean) => void;
  toggleCompactMode: () => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  gradient: GradientConfig;
  updateGradient: (next: GradientConfig) => void;
  bgPattern: BgPattern;
  updateBgPattern: (pattern: BgPattern) => void;
  resetGradient: () => void;
}

const MimiContext = createContext<MimiContextValue | null>(null);

function playDmMentionChime(): void {
  if (typeof window === "undefined" || typeof AudioContext === "undefined") {
    return;
  }
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 soft pastel chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export function MimiProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<DraftView | null>(null);
  const [quotingPost, setQuotingPost] = useState<PostView | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [compactMode, setCompactModeState] = useState(false);
  const [bgPattern, setBgPattern] = useState<BgPattern>("dots");
  const [gradient, setGradient] = useState<GradientConfig>(
    LIGHT_GRADIENT_PRESETS[0]
  );

  // Hydrate saved theme, pattern & gradient from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedTheme = window.localStorage.getItem("mimi_theme");
    const initialTheme: ThemeMode = savedTheme === "dark" ? "dark" : "light";
    setTheme(initialTheme);
    const savedCompact = window.localStorage.getItem("mimi_compact_mode");
    const initialCompact =
      savedCompact !== null
        ? savedCompact === "1"
        : window.localStorage.getItem("mimi_fast_mode") === "1";
    setCompactModeState(initialCompact);

    const savedPattern = window.localStorage.getItem("mimi_bg_pattern");
    if (
      savedPattern === "none" ||
      savedPattern === "dots" ||
      savedPattern === "gingham" ||
      savedPattern === "grid" ||
      savedPattern === "sparkles"
    ) {
      setBgPattern(savedPattern);
    }

    const savedGradRaw = window.localStorage.getItem("mimi_gradient");
    if (savedGradRaw) {
      try {
        const parsed = JSON.parse(savedGradRaw) as Partial<GradientConfig>;
        if (parsed.grad1 && parsed.grad2 && parsed.grad3) {
          setGradient({
            id: parsed.id || "personalizado",
            label: parsed.label || "Personalizado",
            grad1: parsed.grad1,
            grad2: parsed.grad2,
            grad3: parsed.grad3,
            angle: typeof parsed.angle === "number" ? parsed.angle : 135,
          });
          return;
        }
      } catch {
        // Ignore malformed saved gradient
      }
    }
    setGradient(
      initialTheme === "dark"
        ? DARK_GRADIENT_PRESETS[0]
        : LIGHT_GRADIENT_PRESETS[0]
    );
  }, []);

  // Apply theme, compactMode, pattern, gradient & dynamic color palette CSS variables
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.compactMode = compactMode ? "1" : "0";
    root.dataset.bgPattern = bgPattern;
    root.style.setProperty("--bg-grad-1", gradient.grad1);
    root.style.setProperty("--bg-grad-2", gradient.grad2);
    root.style.setProperty("--bg-grad-3", gradient.grad3);
    root.style.setProperty("--bg-angle", `${gradient.angle}deg`);
    const paletteVars = buildDynamicPaletteVars(gradient, theme);
    for (const [key, value] of Object.entries(paletteVars)) {
      root.style.setProperty(key, value);
    }
    if (typeof window !== "undefined") {
      window.MimiAndroid?.setTheme?.(theme);
    }
  }, [theme, compactMode, bgPattern, gradient]);

  const setCompactMode = useCallback((enabled: boolean) => {
    setCompactModeState(enabled);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mimi_compact_mode", enabled ? "1" : "0");
    }
  }, []);

  const toggleCompactMode = useCallback(() => {
    setCompactMode(!compactMode);
  }, [compactMode, setCompactMode]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setTheme(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mimi_theme", mode);
    }
    setGradient((prev) => {
      const isLightPreset = LIGHT_GRADIENT_PRESETS.some((p) => p.id === prev.id);
      const isDarkPreset = DARK_GRADIENT_PRESETS.some((p) => p.id === prev.id);
      if (mode === "dark" && isLightPreset) {
        const next = DARK_GRADIENT_PRESETS[0];
        if (typeof window !== "undefined") {
          window.localStorage.setItem("mimi_gradient", JSON.stringify(next));
        }
        return next;
      }
      if (mode === "light" && isDarkPreset) {
        const next = LIGHT_GRADIENT_PRESETS[0];
        if (typeof window !== "undefined") {
          window.localStorage.setItem("mimi_gradient", JSON.stringify(next));
        }
        return next;
      }
      return prev;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode(theme === "dark" ? "light" : "dark");
  }, [theme, setThemeMode]);

  const updateGradient = useCallback((next: GradientConfig) => {
    setGradient(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mimi_gradient", JSON.stringify(next));
    }
  }, []);

  const updateBgPattern = useCallback((next: BgPattern) => {
    setBgPattern(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mimi_bg_pattern", next);
    }
  }, []);

  const resetGradient = useCallback(() => {
    const def =
      theme === "dark" ? DARK_GRADIENT_PRESETS[0] : LIGHT_GRADIENT_PRESETS[0];
    updateGradient(def);
    updateBgPattern("dots");
  }, [theme, updateGradient, updateBgPattern]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2800);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!hasSupabaseEnv()) {
      setUnreadCount(0);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setUnreadCount(0);
      return;
    }
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", user.id)
      .is("read_at", null);
    setUnreadCount(count ?? 0);
  }, [supabase]);

  const refreshUnreadDmCount = useCallback(async () => {
    if (!hasSupabaseEnv()) {
      setUnreadDmCount(0);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setUnreadDmCount(0);
      return;
    }
    const { count, error } = await supabase
      .from("direct_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", user.id)
      .is("read_at", null);
    if (error) {
      setUnreadDmCount(0);
      return;
    }
    setUnreadDmCount(count ?? 0);
  }, [supabase]);

  const refreshProfile = useCallback(async () => {
    if (!hasSupabaseEnv()) {
      setProfile(null);
      setUnreadCount(0);
      setUnreadDmCount(0);
      setAuthLoading(false);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setProfile(null);
      setUnreadCount(0);
      setUnreadDmCount(0);
      setAuthLoading(false);
      return;
    }

    const { data: prof, error: profErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profErr) {
      showToast(`Erro ao carregar perfil: ${profErr.message}`);
      setProfile(null);
      setAuthLoading(false);
      return;
    }

    if (prof) {
      setProfile(prof as Profile);
      setAuthLoading(false);
      await Promise.all([refreshUnreadCount(), refreshUnreadDmCount()]);
      return;
    }

    // Auto-heal if auth user exists before trigger/migration ran
    const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
    const rawName = (
      meta.display_name ||
      meta.full_name ||
      meta.name ||
      user.email?.split("@")[0] ||
      "Mimi"
    )
      .trim()
      .slice(0, 50);

    const rawMetaHandle = (meta.handle || "").replace(/^@+/, "").toLowerCase();
    const base =
      rawName
        .toLowerCase()
        .replace(/[^a-z0-9._]+/g, "")
        .slice(0, 18) || "mimi";
    const candidateHandle = /^[a-z0-9._]{3,24}$/.test(rawMetaHandle)
      ? rawMetaHandle
      : `${base.length >= 3 ? base : "mimi"}_${user.id.replace(/-/g, "").slice(0, 4)}`;

    const { data: createdProf, error: createErr } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          handle: candidateHandle,
          display_name: rawName,
          avatar_url: meta.avatar_url || meta.picture || null,
          needs_onboarding: !/^[a-z0-9._]{3,24}$/.test(rawMetaHandle),
        },
        { onConflict: "id" }
      )
      .select("*")
      .maybeSingle();

    if (createErr) {
      showToast(`Erro ao inicializar perfil: ${createErr.message}`);
      setProfile(null);
    } else {
      setProfile((createdProf as Profile | null) ?? null);
    }
    setAuthLoading(false);
    await Promise.all([refreshUnreadCount(), refreshUnreadDmCount()]);
  }, [supabase, refreshUnreadCount, refreshUnreadDmCount, showToast]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const authError =
        params.get("authError") ||
        params.get("error_description") ||
        params.get("error");
      if (authError) {
        showToast(`Não foi possível concluir o login: ${authError}`);
      }
    }

    void refreshProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void refreshProfile();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, refreshProfile, showToast]);

  // Realtime unread notifications & direct messages counters
  useEffect(() => {
    if (!profile?.id) return;

    const notifChannel = supabase
      .channel(`mimi-notif-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${profile.id}`,
        },
        () => {
          void refreshUnreadCount();
        }
      )
      .subscribe();

    const dmChannel = supabase
      .channel(`mimi-dm-badge-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${profile.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as {
              content?: string;
              recipient_id?: string;
            } | null;
            if (
              incoming?.recipient_id === profile.id &&
              typeof incoming.content === "string" &&
              textMentionsHandle(incoming.content, profile.handle)
            ) {
              playDmMentionChime();
            }
          }
          void refreshUnreadDmCount();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(notifChannel);
      void supabase.removeChannel(dmChannel);
    };
  }, [profile?.id, profile?.handle, supabase, refreshUnreadCount, refreshUnreadDmCount]);

  const openAuthModal = useCallback((tab: "login" | "signup" = "login") => {
    setAuthTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setUnreadCount(0);
    setUnreadDmCount(0);
    showToast("Até logo! Seu cantinho está guardado.");
  }, [supabase, showToast]);

  return (
    <MimiContext.Provider
      value={{
        profile,
        authLoading,
        unreadCount,
        setUnreadCount,
        unreadDmCount,
        refreshUnreadDmCount,
        refreshProfile,
        refreshUnreadCount,
        openAuthModal,
        closeAuthModal,
        showToast,
        openLightbox: (url) => setLightboxUrl(url),
        pendingDraft,
        setPendingDraft,
        quotingPost,
        setQuotingPost,
        signOut,
        compactMode,
        setCompactMode,
        toggleCompactMode,
        theme,
        toggleTheme,
        setThemeMode,
        gradient,
        updateGradient,
        bgPattern,
        updateBgPattern,
        resetGradient,
      }}
    >
      <CallProvider>{children}</CallProvider>

      {authModalOpen && (
        <AuthModal
          initialTab={authTab}
          onClose={closeAuthModal}
          onSuccess={async () => {
            closeAuthModal();
            await refreshProfile();
          }}
        />
      )}

      {profile?.needs_onboarding && (
        <OnboardingModal
          profile={profile}
          onComplete={async () => {
            await refreshProfile();
          }}
        />
      )}

      {lightboxUrl && (
        <div
          className="lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Visualização da imagem"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxUrl(null);
          }}
        >
          <button
            type="button"
            className="lightbox-close"
            aria-label="Fechar imagem"
            onClick={() => setLightboxUrl(null)}
          >
            ✕
          </button>
          <img
            src={lightboxUrl}
            alt="Imagem ampliada do post"
            className="lightbox-img"
          />
        </div>
      )}

      <div className={`toast ${toastVisible ? "show" : ""}`} role="status">
        {toastMsg}
      </div>
    </MimiContext.Provider>
  );
}

export function useMimi() {
  const ctx = useContext(MimiContext);
  if (!ctx) {
    throw new Error("useMimi precisa ser usado dentro de MimiProvider.");
  }
  return ctx;
}
