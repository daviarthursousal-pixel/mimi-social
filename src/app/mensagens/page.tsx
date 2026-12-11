import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { MessagesView } from "@/components/MessagesView";

export default function MessagesPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="card empty">
            <span>✉</span>Carregando mensagens...
          </div>
        }
      >
        <MessagesView />
      </Suspense>
    </AppShell>
  );
}
