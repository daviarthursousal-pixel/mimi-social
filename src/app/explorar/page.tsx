import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ExploreView } from "@/components/ExploreView";

export default function ExplorePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="card empty">
            <span>🌈</span>Carregando explorar...
          </div>
        }
      >
        <ExploreView />
      </Suspense>
    </AppShell>
  );
}
