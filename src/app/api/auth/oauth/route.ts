import {
  createApiContext,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const body = await parseJsonBody<{ provider?: string; next?: string }>(
      request
    );
    const provider = body?.provider;
    if (provider !== "google" && provider !== "discord") {
      recordApiMetric("auth.oauth", "client_error", startedAt);
      return jsonError(
        "Provedor OAuth inválido. Use 'google' ou 'discord'.",
        400,
        "validation_error"
      );
    }

    const rawNext = typeof body?.next === "string" ? body.next : "/";
    const safeNext =
      rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
    const origin = new URL(request.url).origin;
    const redirectTo =
      safeNext === "/"
        ? `${origin}/auth/callback`
        : `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const { supabase } = await createApiContext(request);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });

    if (error || !data?.url) {
      recordApiMetric("auth.oauth", "error", startedAt);
      return jsonError(
        error?.message || "Não foi possível gerar URL OAuth.",
        500,
        "oauth_failed"
      );
    }

    recordApiMetric("auth.oauth", "success", startedAt);
    return jsonOk({ provider, url: data.url });
  } catch (err) {
    recordApiMetric("auth.oauth", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao iniciar OAuth.",
      500,
      "internal_error"
    );
  }
}
