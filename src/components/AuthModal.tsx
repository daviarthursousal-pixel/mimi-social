"use client";

import { useMemo, useState } from "react";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL, isValidHandle, normalizeHandle } from "@/lib/format";
import { uploadMediaFile } from "@/lib/storage";
import { useMimi } from "@/components/MimiContext";
import {
  CloudIcon,
  EnvelopeIcon,
  FlowerIcon,
  RibbonBowIcon,
  SparkleIcon,
} from "@/components/MimiIcons";
import type { Profile } from "@/types/database";

export function AuthForm({
  initialTab = "login",
  nextPath = "/",
  onClose,
  onSuccess,
}: {
  initialTab?: "login" | "signup";
  nextPath?: string;
  onClose?: () => void;
  onSuccess: () => Promise<void>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const { showToast } = useMimi();

  const [tab, setTab] = useState<"login" | "signup">(initialTab);
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmEmailPending, setConfirmEmailPending] = useState<string | null>(
    null
  );

  async function handleOAuth(provider: "google" | "discord") {
    if (!hasSupabaseEnv()) {
      showToast(
        "Chaves do Supabase não carregadas. Verifique .env.local na raiz e reinicie o npm run dev."
      );
      return;
    }

    setBusy(true);
    const safeNext =
      nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
    const inAndroidApp =
      typeof window !== "undefined" &&
      Boolean(window.MimiAndroid?.openAuthTab);

    const callbackParams = new URLSearchParams();
    if (safeNext !== "/") callbackParams.set("next", safeNext);
    if (inAndroidApp) callbackParams.set("app_redirect", "1");
    const callbackQs = callbackParams.toString();
    const redirectTo = callbackQs
      ? `${window.location.origin}/auth/callback?${callbackQs}`
      : `${window.location.origin}/auth/callback`;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        ...(inAndroidApp ? { skipBrowserRedirect: true } : {}),
      },
    });

    if (error) {
      showToast(`Erro ao conectar com ${provider}: ${error.message}`);
      setBusy(false);
      return;
    }

    if (data?.url) {
      if (inAndroidApp && window.MimiAndroid?.openAuthTab) {
        window.MimiAndroid.openAuthTab(data.url);
        const onResume = () => {
          if (document.visibilityState === "visible") {
            setBusy(false);
            document.removeEventListener("visibilitychange", onResume);
          }
        };
        document.addEventListener("visibilitychange", onResume);
        setTimeout(() => setBusy(false), 6000);
      } else {
        window.location.assign(data.url);
      }
    } else {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setConfirmEmailPending(null);

    if (!hasSupabaseEnv()) {
      showToast(
        "Chaves do Supabase não carregadas. Verifique .env.local na raiz e reinicie o npm run dev."
      );
      return;
    }

    if (!email.trim() || !password) {
      showToast("Preencha seu e-mail e senha");
      return;
    }

    if (tab === "login") {
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      setBusy(false);
      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setConfirmEmailPending(email.trim());
          showToast("Confirme seu e-mail antes de entrar");
        } else {
          showToast("E-mail ou senha inválidos.");
        }
        return;
      }
      showToast("Que bom te ver de volta!");
      await onSuccess();
      return;
    }

    // Signup
    const cleanName = displayName.trim();
    const cleanHandle = normalizeHandle(handle);

    if (!cleanName) {
      showToast("Escolha um nome de exibição");
      return;
    }
    if (!isValidHandle(cleanHandle)) {
      showToast("O usuário deve ter 3 a 24 caracteres (a-z, 0-9, . ou _).");
      return;
    }
    if (password.length < 8) {
      showToast("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    setBusy(true);

    const { data: taken } = await supabase
      .from("profiles")
      .select("id")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (taken) {
      setBusy(false);
      showToast(`@${cleanHandle} já está em uso. Tente outro!`);
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          display_name: cleanName,
          handle: cleanHandle,
        },
      },
    });

    setBusy(false);

    if (error) {
      showToast(`Não foi possível criar a conta: ${error.message}`);
      return;
    }

    if (!data.session) {
      setConfirmEmailPending(email.trim());
      setTab("login");
      showToast("Conta criada! Confirme seu e-mail para entrar");
      return;
    }

    showToast("Bem-vinda ao mimi! Seu cantinho está pronto");
    await onSuccess();
  }

  return (
    <>
      <h2 className="inline-icon-text">
        Bem-vinda ao mimi! <RibbonBowIcon size={20} />
      </h2>
      <p>Entre no seu cantinho ou crie sua conta para postar e interagir.</p>

      <div className="auth-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "login"}
          className={`auth-tab ${tab === "login" ? "active" : ""}`}
          onClick={() => {
            setTab("login");
            setConfirmEmailPending(null);
          }}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "signup"}
          className={`auth-tab ${tab === "signup" ? "active" : ""}`}
          onClick={() => {
            setTab("signup");
            setConfirmEmailPending(null);
          }}
        >
          Criar conta
        </button>
      </div>

      {confirmEmailPending && (
        <div className="auth-notice" role="status">
          <strong className="inline-icon-text">
            Conta criada para {confirmEmailPending}! <EnvelopeIcon size={15} />
          </strong>
          <br />
          O Supabase está pedindo confirmação de e-mail antes do primeiro login.
          Clique no link enviado para sua caixa de entrada (ou desative{" "}
          <b>Confirm email</b> em{" "}
          <i>Supabase → Authentication → Providers → Email</i> para entrar na
          hora).
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {tab === "signup" && (
          <>
            <label htmlFor="authDisplayName">Nome de exibição</label>
            <input
              id="authDisplayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Como podemos te chamar?"
              maxLength={50}
              autoComplete="name"
            />

            <label htmlFor="authHandle">Seu nome de usuário</label>
            <div className="handle-field">
              <span className="handle-prefix" aria-hidden="true">
                @
              </span>
              <input
                id="authHandle"
                type="text"
                value={handle}
                onChange={(e) =>
                  setHandle(
                    e.target.value.replace(/@+/g, "").toLowerCase()
                  )
                }
                placeholder="seuusuario"
                maxLength={24}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          </>
        )}

        <label htmlFor="authEmail">E-mail</label>
        <input
          id="authEmail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="voce@exemplo.com"
          autoComplete="email"
        />

        <label htmlFor="authPassword">Senha</label>
        <input
          id="authPassword"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Pelo menos 8 caracteres"
          autoComplete={tab === "login" ? "current-password" : "new-password"}
        />

        <div className="connect-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleOAuth("google")}
          >
            Google
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleOAuth("discord")}
          >
            Discord
          </button>
        </div>

        <div className="modal-buttons">
          {onClose && (
            <button type="button" className="soft-btn" onClick={onClose}>
              Agora não
            </button>
          )}
          <button type="submit" className="primary-btn inline-icon-text" disabled={busy}>
            {busy ? (
              "Aguarde..."
            ) : (
              <>
                {tab === "login" ? "Entrar" : "Criar conta"}{" "}
                <SparkleIcon size={14} />
              </>
            )}
          </button>
        </div>
      </form>
    </>
  );
}

export function AuthModal({
  initialTab = "login",
  onClose,
  onSuccess,
}: {
  initialTab?: "login" | "signup";
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Autenticação"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <AuthForm
          initialTab={initialTab}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </div>
    </div>
  );
}

export function OnboardingModal({
  profile,
  onComplete,
}: {
  profile: Profile;
  onComplete: () => Promise<void>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const { showToast } = useMimi();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [handle, setHandle] = useState(profile.handle);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMediaFile(supabase, profile.id, "avatars", file);
      setAvatarUrl(url);
      showToast("Foto enviada!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao enviar foto.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = displayName.trim();
    const cleanHandle = normalizeHandle(handle);

    if (!cleanName) {
      showToast("Escolha um nome de exibição");
      return;
    }
    if (!isValidHandle(cleanHandle)) {
      showToast("O usuário deve ter 3 a 24 caracteres (a-z, 0-9, . ou _).");
      return;
    }

    setBusy(true);

    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("handle", cleanHandle)
      .neq("id", profile.id)
      .maybeSingle();

    if (existing) {
      setBusy(false);
      showToast(`@${cleanHandle} já está em uso. Escolha outro!`);
      return;
    }

    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: cleanName,
        handle: cleanHandle,
        avatar_url: avatarUrl || null,
        needs_onboarding: false,
      })
      .eq("id", profile.id);

    setBusy(false);

    if (error) {
      showToast(`Erro ao salvar perfil: ${error.message}`);
      return;
    }

    showToast("Tudo pronto! Bem-vinda ao mimi");
    await onComplete();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Finalize seu perfil"
    >
      <div className="modal">
        <h2 className="inline-icon-text">
          Deixe seu @ com a sua cara <FlowerIcon size={18} />
        </h2>
        <p>
          Como é seu primeiro acesso por login social, escolha seu @ único para
          começar.
        </p>

        <form onSubmit={handleSave}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img
              src={avatarUrl || DEFAULT_AVATAR_URL}
              alt="Prévia do avatar"
              className="avatar"
              style={{ width: 56, height: 56 }}
            />
            <label
              className="soft-btn"
              style={{ margin: 0, cursor: "pointer", display: "inline-block" }}
            >
              {uploading ? "Enviando..." : "Escolher foto"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                onChange={handleAvatarChange}
              />
            </label>
          </div>

          <label htmlFor="onbName">Nome de exibição</label>
          <input
            id="onbName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={50}
          />

          <label htmlFor="onbHandle">Seu @ único</label>
          <div className="handle-field">
            <span className="handle-prefix" aria-hidden="true">
              @
            </span>
            <input
              id="onbHandle"
              type="text"
              value={handle}
              onChange={(e) =>
                setHandle(e.target.value.replace(/@+/g, "").toLowerCase())
              }
              maxLength={24}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="modal-buttons">
            <button
              type="submit"
              className="primary-btn inline-icon-text"
              disabled={busy || uploading}
            >
              {busy ? (
                "Salvando..."
              ) : (
                <>
                  Começar <SparkleIcon size={14} />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
