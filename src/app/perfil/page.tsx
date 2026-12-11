"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useMimi } from "@/components/MimiContext";

function MyProfileRedirect() {
  const router = useRouter();
  const { profile, authLoading, openAuthModal } = useMimi();

  useEffect(() => {
    if (!authLoading && profile) {
      router.replace(`/u/${profile.handle}`);
    }
  }, [authLoading, profile, router]);

  return (
    <div className="card empty">
      <span>☺</span>
      {authLoading ? (
        "Abrindo seu perfil..."
      ) : (
        <>
          Entre na sua conta para ver e editar seu perfil.
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary-btn"
              onClick={() => openAuthModal("login")}
            >
              Entrar ✨
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function PerfilPage() {
  return (
    <AppShell>
      <MyProfileRedirect />
    </AppShell>
  );
}
