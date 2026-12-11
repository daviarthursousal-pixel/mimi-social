import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchNotifications } from "@/lib/feed-data";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("notifications.list", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const notifications = await fetchNotifications(supabase, user.id);
    const unreadCount = notifications.filter((n) => !n.read_at).length;

    recordApiMetric("notifications.list", "success", startedAt);
    return jsonOk({ notifications, unread_count: unreadCount });
  } catch (err) {
    recordApiMetric("notifications.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar notificações.",
      500,
      "internal_error"
    );
  }
}

export async function PATCH(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("notifications.read", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{ ids?: unknown }>(request);
    const now = new Date().toISOString();
    const ids = Array.isArray(body?.ids)
      ? body.ids.filter((id): id is string => typeof id === "string" && isUuid(id))
      : null;

    let query = supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("recipient_id", user.id)
      .is("read_at", null);

    if (ids && ids.length > 0) {
      query = query.in("id", ids);
    }

    const { error } = await query;
    if (error) {
      recordApiMetric("notifications.read", "error", startedAt);
      return jsonError(error.message, 400, "notifications_update_failed");
    }

    recordApiMetric("notifications.read", "success", startedAt);
    return jsonOk({ marked_read_at: now });
  } catch (err) {
    recordApiMetric("notifications.read", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao marcar notificações.",
      500,
      "internal_error"
    );
  }
}
