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
import type { DraftView, Profile } from "@/types/database";
import { AuthModal, OnboardingModal } from "@/components/AuthModal";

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
  signOut: () => Promise<void>;
}

const MimiContext = createContext<MimiContextValue | null>(null);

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
  const [toastMsg, setToastMsg] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        () => {
          void refreshUnreadDmCount();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(notifChannel);
      void supabase.removeChannel(dmChannel);
    };
  }, [profile?.id, supabase, refreshUnreadCount, refreshUnreadDmCount]);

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
    showToast("Até logo! Seu cantinho está guardado 🌷");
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
        signOut,
      }}
    >
      {children}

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
