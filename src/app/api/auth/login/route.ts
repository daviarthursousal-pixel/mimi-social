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
    const body = await parseJsonBody<{ email?: string; password?: string }>(
      request
    );
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      recordApiMetric("auth.login", "client_error", startedAt);
      return jsonError("Informe e-mail e senha.", 400, "validation_error");
    }

    const { supabase } = await createApiContext(request);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user || !data.session) {
      recordApiMetric("auth.login", "client_error", startedAt);
      return jsonError(
        error?.message || "E-mail ou senha inválidos.",
        401,
        "invalid_credentials"
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();

    recordApiMetric("auth.login", "success", startedAt);
    return jsonOk({
      user: {
        id: data.user.id,
        email: data.user.email ?? null,
      },
      profile: profile ?? null,
      access_token: data.session.access_token,
      expires_at: data.session.expires_at ?? null,
    });
  } catch (err) {
    recordApiMetric("auth.login", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao autenticar.",
      500,
      "internal_error"
    );
  }
}
