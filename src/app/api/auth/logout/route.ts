import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase } = await createApiContext(request);
    const { error } = await supabase.auth.signOut();
    if (error) {
      recordApiMetric("auth.logout", "error", startedAt);
      return jsonError(error.message, 500, "logout_failed");
    }
    recordApiMetric("auth.logout", "success", startedAt);
    return jsonOk({ signedOut: true });
  } catch (err) {
    recordApiMetric("auth.logout", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao encerrar sessão.",
      500,
      "internal_error"
    );
  }
}
