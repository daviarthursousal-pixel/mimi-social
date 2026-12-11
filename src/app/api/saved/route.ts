import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchSavedPosts } from "@/lib/feed-data";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("saved.list", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const cursor = new URL(request.url).searchParams.get("cursor");
    const result = await fetchSavedPosts(supabase, user.id, cursor);
    recordApiMetric("saved.list", "success", startedAt);
    return jsonOk(result);
  } catch (err) {
    recordApiMetric("saved.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar posts salvos.",
      500,
      "internal_error"
    );
  }
}
