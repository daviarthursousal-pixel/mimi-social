import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchConversations, searchDmRecipients } from "@/lib/dm-data";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("messages.list", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const search = new URL(request.url).searchParams.get("search");
    if (search !== null) {
      const recipients = await searchDmRecipients(supabase, user.id, search);
      recordApiMetric("messages.list", "success", startedAt);
      return jsonOk({ recipients });
    }

    const res = await fetchConversations(supabase, user.id);
    if (res.missingSchema) {
      recordApiMetric("messages.list", "client_error", startedAt);
      return jsonError(
        "Tabela direct_messages ausente. Execute a migração 0003_replies_and_dm.sql.",
        503,
        "schema_not_migrated"
      );
    }

    const unreadCount = res.conversations.reduce(
      (sum, c) => sum + c.unread_count,
      0
    );

    recordApiMetric("messages.list", "success", startedAt);
    return jsonOk({
      conversations: res.conversations,
      unread_count: unreadCount,
    });
  } catch (err) {
    recordApiMetric("messages.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar conversas.",
      500,
      "internal_error"
    );
  }
}
