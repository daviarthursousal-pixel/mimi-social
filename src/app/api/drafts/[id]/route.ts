import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import {
  isSafeMediaUrl,
  MAX_POST_IMAGES,
  MAX_POST_LENGTH,
} from "@/lib/format";
import type { PollDuration } from "@/types/database";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("drafts.update", "client_error", startedAt);
      return jsonError("ID de rascunho inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("drafts.update", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{
      content?: string;
      image_urls?: unknown;
      poll_options?: unknown;
      poll_duration?: PollDuration | null;
    }>(request);

    if (!body) {
      recordApiMetric("drafts.update", "client_error", startedAt);
      return jsonError("Corpo JSON inválido.", 400, "invalid_json");
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.content === "string") {
      if (body.content.trim().length > MAX_POST_LENGTH) {
        recordApiMetric("drafts.update", "client_error", startedAt);
        return jsonError(
          `Máximo de ${MAX_POST_LENGTH} caracteres.`,
          400,
          "validation_error"
        );
      }
      updates.content = body.content.trim();
    }
    if (Array.isArray(body.image_urls)) {
      const urls = body.image_urls.filter(
        (u): u is string => typeof u === "string" && isSafeMediaUrl(u)
      );
      if (urls.length > MAX_POST_IMAGES) {
        recordApiMetric("drafts.update", "client_error", startedAt);
        return jsonError(
          `Máximo de ${MAX_POST_IMAGES} imagens.`,
          400,
          "validation_error"
        );
      }
      updates.image_urls = urls;
    }
    if (Array.isArray(body.poll_options)) {
      updates.poll_options = body.poll_options
        .filter((o): o is string => typeof o === "string")
        .map((o) => o.trim())
        .filter(Boolean)
        .slice(0, 4);
    }
    if (body.poll_duration !== undefined) {
      updates.poll_duration = body.poll_duration;
    }

    const { data, error } = await supabase
      .from("drafts")
      .update(updates)
      .eq("id", id)
      .eq("author_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) {
      recordApiMetric("drafts.update", "error", startedAt);
      return jsonError(error.message, 400, "draft_update_failed");
    }
    if (!data) {
      recordApiMetric("drafts.update", "client_error", startedAt);
      return jsonError("Rascunho não encontrado.", 404, "not_found");
    }

    recordApiMetric("drafts.update", "success", startedAt);
    return jsonOk({ draft: data });
  } catch (err) {
    recordApiMetric("drafts.update", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao atualizar rascunho.",
      500,
      "internal_error"
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("drafts.delete", "client_error", startedAt);
      return jsonError("ID de rascunho inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("drafts.delete", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error, count } = await supabase
      .from("drafts")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("author_id", user.id);

    if (error) {
      recordApiMetric("drafts.delete", "error", startedAt);
      return jsonError(error.message, 400, "draft_delete_failed");
    }
    if (!count) {
      recordApiMetric("drafts.delete", "client_error", startedAt);
      return jsonError("Rascunho não encontrado.", 404, "not_found");
    }

    recordApiMetric("drafts.delete", "success", startedAt);
    return jsonOk({ deleted: true, id });
  } catch (err) {
    recordApiMetric("drafts.delete", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao excluir rascunho.",
      500,
      "internal_error"
    );
  }
}
