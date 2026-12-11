import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchExploreData, fetchSidebarDiscovery } from "@/lib/feed-data";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const cursor = searchParams.get("cursor");

    const { supabase, user } = await createApiContext(request);
    const [explore, discovery] = await Promise.all([
      fetchExploreData(supabase, user?.id ?? null, q, cursor),
      fetchSidebarDiscovery(supabase),
    ]);

    recordApiMetric("explore.search", "success", startedAt);
    return jsonOk({
      query: q.trim(),
      ...explore,
      trending: discovery.trending,
    });
  } catch (err) {
    recordApiMetric("explore.search", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao pesquisar.",
      500,
      "internal_error"
    );
  }
}
