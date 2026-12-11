import {
  createApiContext,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import {
  isSafeMediaUrl,
  isValidHandle,
  normalizeHandle,
} from "@/lib/format";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("profiles.me.get", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      recordApiMetric("profiles.me.get", "error", startedAt);
      return jsonError(error.message, 500, "profile_fetch_failed");
    }

    recordApiMetric("profiles.me.get", "success", startedAt);
    return jsonOk({ profile: data ?? null });
  } catch (err) {
    recordApiMetric("profiles.me.get", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar perfil.",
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
      recordApiMetric("profiles.me.update", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{
      display_name?: string;
      handle?: string;
      bio?: string;
      avatar_url?: string | null;
      cover_url?: string | null;
      needs_onboarding?: boolean;
    }>(request);

    if (!body) {
      recordApiMetric("profiles.me.update", "client_error", startedAt);
      return jsonError("Corpo JSON inválido.", 400, "invalid_json");
    }

    const updates: Record<string, unknown> = {};

    if (typeof body.display_name === "string") {
      const cleanName = body.display_name.trim();
      if (!cleanName || cleanName.length > 50) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError(
          "display_name deve ter entre 1 e 50 caracteres.",
          400,
          "validation_error"
        );
      }
      updates.display_name = cleanName;
    }

    if (typeof body.handle === "string") {
      const cleanHandle = normalizeHandle(body.handle);
      if (!isValidHandle(cleanHandle)) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError(
          "handle deve ter 3 a 24 caracteres (a-z, 0-9, . ou _).",
          400,
          "validation_error"
        );
      }
      const { data: taken } = await supabase
        .from("profiles")
        .select("id")
        .eq("handle", cleanHandle)
        .neq("id", user.id)
        .maybeSingle();
      if (taken) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError(
          `@${cleanHandle} já está em uso.`,
          409,
          "handle_taken"
        );
      }
      updates.handle = cleanHandle;
    }

    if (typeof body.bio === "string") {
      const cleanBio = body.bio.trim();
      if (cleanBio.length > 160) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError(
          "bio pode ter no máximo 160 caracteres.",
          400,
          "validation_error"
        );
      }
      updates.bio = cleanBio;
    }

    if (body.avatar_url !== undefined) {
      if (body.avatar_url !== null && !isSafeMediaUrl(body.avatar_url)) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError("avatar_url inválida.", 400, "validation_error");
      }
      updates.avatar_url = body.avatar_url;
    }

    if (body.cover_url !== undefined) {
      if (body.cover_url !== null && !isSafeMediaUrl(body.cover_url)) {
        recordApiMetric("profiles.me.update", "client_error", startedAt);
        return jsonError("cover_url inválida.", 400, "validation_error");
      }
      updates.cover_url = body.cover_url;
    }

    if (typeof body.needs_onboarding === "boolean") {
      updates.needs_onboarding = body.needs_onboarding;
    }

    if (Object.keys(updates).length === 0) {
      recordApiMetric("profiles.me.update", "client_error", startedAt);
      return jsonError(
        "Nenhum campo válido informado para atualização.",
        400,
        "validation_error"
      );
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select("*")
      .single();

    if (error || !data) {
      recordApiMetric("profiles.me.update", "error", startedAt);
      return jsonError(
        error?.message || "Erro ao atualizar perfil.",
        400,
        "profile_update_failed"
      );
    }

    recordApiMetric("profiles.me.update", "success", startedAt);
    return jsonOk({ profile: data });
  } catch (err) {
    recordApiMetric("profiles.me.update", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao atualizar perfil.",
      500,
      "internal_error"
    );
  }
}
