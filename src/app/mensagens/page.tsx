import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { MessagesView } from "@/components/MessagesView";
import { EnvelopeIcon } from "@/components/MimiIcons";

export default function MessagesPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="card empty">
            <span>
              <EnvelopeIcon size={30} />
            </span>
            Carregando mensagens...
          </div>
        }
      >
        <MessagesView />
      </Suspense>
    </AppShell>
  );
}
