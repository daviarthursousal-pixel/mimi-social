import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchSidebarDiscovery } from "@/lib/feed-data";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase } = await createApiContext(request);
    const data = await fetchSidebarDiscovery(supabase);
    recordApiMetric("discovery.get", "success", startedAt);
    return jsonOk(data);
  } catch (err) {
    recordApiMetric("discovery.get", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar descoberta.",
      500,
      "internal_error"
    );
  }
}
