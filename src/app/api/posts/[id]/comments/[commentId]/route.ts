import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id, commentId } = await params;
    if (!isUuid(id) || !isUuid(commentId)) {
      recordApiMetric("comments.delete", "client_error", startedAt);
      return jsonError("ID inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("comments.delete", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error, count } = await supabase
      .from("post_comments")
      .delete({ count: "exact" })
      .eq("id", commentId)
      .eq("post_id", id);

    if (error) {
      recordApiMetric("comments.delete", "client_error", startedAt);
      return jsonError(error.message, 400, "comment_delete_failed");
    }
    if (!count) {
      recordApiMetric("comments.delete", "client_error", startedAt);
      return jsonError(
        "Comentário não encontrado ou sem permissão.",
        404,
        "not_found"
      );
    }

    recordApiMetric("comments.delete", "success", startedAt);
    return jsonOk({ deleted: true, comment_id: commentId });
  } catch (err) {
    recordApiMetric("comments.delete", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao excluir comentário.",
      500,
      "internal_error"
    );
  }
}
