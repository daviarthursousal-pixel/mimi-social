"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AuthForm } from "@/components/AuthModal";
import { useMimi } from "@/components/MimiContext";
import { RibbonBowIcon } from "@/components/MimiIcons";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/";
  const safeNext =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const { profile, authLoading, refreshProfile } = useMimi();

  useEffect(() => {
    if (!authLoading && profile) {
      router.replace(safeNext);
    }
  }, [authLoading, profile, router, safeNext]);

  return (
    <div className="card-slot">
      <div className="card modal" style={{ margin: "0 auto" }}>
        <AuthForm
          nextPath={safeNext}
          onSuccess={async () => {
            await refreshProfile();
            router.replace(safeNext);
          }}
        />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="card empty">
            <span>
              <RibbonBowIcon size={30} />
            </span>
            Carregando login...
          </div>
        }
      >
        <LoginContent />
      </Suspense>
    </AppShell>
  );
}
