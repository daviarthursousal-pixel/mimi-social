"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useMimi } from "@/components/MimiContext";
import { SparkleIcon, UserIcon } from "@/components/MimiIcons";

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
      <span>
        <UserIcon size={30} />
      </span>
      {authLoading ? (
        "Abrindo seu perfil..."
      ) : (
        <>
          Entre na sua conta para ver e editar seu perfil.
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary-btn inline-icon-text"
              onClick={() => openAuthModal("login")}
            >
              Entrar <SparkleIcon size={14} />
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
