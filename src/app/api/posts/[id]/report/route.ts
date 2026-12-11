import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("posts.report", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.report", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{ reason?: string }>(request);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 300) {
      recordApiMetric("posts.report", "client_error", startedAt);
      return jsonError(
        "O motivo da denúncia deve ter entre 3 e 300 caracteres.",
        400,
        "validation_error"
      );
    }

    const { data, error } = await supabase
      .from("reports")
      .insert({
        reporter_id: user.id,
        post_id: id,
        reason,
      })
      .select("id, post_id, reason, status, created_at")
      .single();

    if (error || !data) {
      recordApiMetric("posts.report", "client_error", startedAt);
      return jsonError(
        error?.message || "Não foi possível registrar a denúncia.",
        400,
        "report_failed"
      );
    }

    recordApiMetric("posts.report", "success", startedAt);
    return jsonOk({ report: data }, 201);
  } catch (err) {
    recordApiMetric("posts.report", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao enviar denúncia.",
      500,
      "internal_error"
    );
  }
}
