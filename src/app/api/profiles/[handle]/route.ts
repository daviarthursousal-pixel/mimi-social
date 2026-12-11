import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchProfileBundle } from "@/lib/feed-data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const startedAt = performance.now();
  try {
    const { handle } = await params;
    const { supabase, user } = await createApiContext(request);
    const bundle = await fetchProfileBundle(
      supabase,
      handle,
      user?.id ?? null
    );

    if (!bundle.profile) {
      recordApiMetric("profiles.get", "client_error", startedAt);
      return jsonError(`Perfil @${handle} não encontrado.`, 404, "not_found");
    }

    recordApiMetric("profiles.get", "success", startedAt);
    return jsonOk(bundle);
  } catch (err) {
    recordApiMetric("profiles.get", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar perfil.",
      500,
      "internal_error"
    );
  }
}
