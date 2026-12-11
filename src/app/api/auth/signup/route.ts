import {
  createApiContext,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import { isValidHandle, normalizeHandle } from "@/lib/format";

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const body = await parseJsonBody<{
      email?: string;
      password?: string;
      display_name?: string;
      handle?: string;
    }>(request);

    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const displayName =
      typeof body?.display_name === "string" ? body.display_name.trim() : "";
    const cleanHandle = normalizeHandle(
      typeof body?.handle === "string" ? body.handle : ""
    );

    if (!email || password.length < 8) {
      recordApiMetric("auth.signup", "client_error", startedAt);
      return jsonError(
        "Informe um e-mail válido e senha com pelo menos 8 caracteres.",
        400,
        "validation_error"
      );
    }
    if (!displayName || displayName.length > 50) {
      recordApiMetric("auth.signup", "client_error", startedAt);
      return jsonError(
        "Nome de exibição deve ter entre 1 e 50 caracteres.",
        400,
        "validation_error"
      );
    }
    if (!isValidHandle(cleanHandle)) {
      recordApiMetric("auth.signup", "client_error", startedAt);
      return jsonError(
        "Handle deve ter 3 a 24 caracteres (a-z, 0-9, . ou _).",
        400,
        "validation_error"
      );
    }

    const { supabase } = await createApiContext(request);
    const { data: taken } = await supabase
      .from("profiles")
      .select("id")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (taken) {
      recordApiMetric("auth.signup", "client_error", startedAt);
      return jsonError(
        `@${cleanHandle} já está em uso.`,
        409,
        "handle_taken"
      );
    }

    const origin = new URL(request.url).origin;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
        data: {
          display_name: displayName,
          handle: cleanHandle,
        },
      },
    });

    if (error) {
      recordApiMetric("auth.signup", "client_error", startedAt);
      return jsonError(error.message, 400, "signup_failed");
    }

    recordApiMetric("auth.signup", "success", startedAt);
    return jsonOk(
      {
        user: data.user
          ? { id: data.user.id, email: data.user.email ?? null }
          : null,
        requires_email_confirmation: !data.session,
        access_token: data.session?.access_token ?? null,
      },
      201
    );
  } catch (err) {
    recordApiMetric("auth.signup", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao criar conta.",
      500,
      "internal_error"
    );
  }
}
