import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("auth.session", "success", startedAt);
      return jsonOk({ authenticated: false, user: null, profile: null });
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      recordApiMetric("auth.session", "error", startedAt);
      return jsonError(error.message, 500, "profile_fetch_failed");
    }

    recordApiMetric("auth.session", "success", startedAt);
    return jsonOk({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email ?? null,
      },
      profile: profile ?? null,
    });
  } catch (err) {
    recordApiMetric("auth.session", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao verificar sessão.",
      500,
      "internal_error"
    );
  }
}
