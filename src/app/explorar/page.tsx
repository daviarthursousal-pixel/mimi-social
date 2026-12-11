import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ExploreView } from "@/components/ExploreView";
import { CompassIcon } from "@/components/MimiIcons";

export default function ExplorePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="card empty">
            <span>
              <CompassIcon size={30} />
            </span>
            Carregando explorar...
          </div>
        }
      >
        <ExploreView />
      </Suspense>
    </AppShell>
  );
}
