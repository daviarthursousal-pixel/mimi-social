import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ messageId: string }> }
) {
  const startedAt = performance.now();
  try {
    const { messageId } = await params;
    if (!isUuid(messageId)) {
      recordApiMetric("messages.delete", "client_error", startedAt);
      return jsonError("ID de mensagem inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("messages.delete", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error, count } = await supabase
      .from("direct_messages")
      .delete({ count: "exact" })
      .eq("id", messageId)
      .eq("sender_id", user.id);

    if (error) {
      recordApiMetric("messages.delete", "error", startedAt);
      return jsonError(error.message, 400, "dm_delete_failed");
    }
    if (!count) {
      recordApiMetric("messages.delete", "client_error", startedAt);
      return jsonError(
        "Mensagem não encontrada ou sem permissão.",
        404,
        "not_found"
      );
    }

    recordApiMetric("messages.delete", "success", startedAt);
    return jsonOk({ deleted: true, id: messageId });
  } catch (err) {
    recordApiMetric("messages.delete", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao excluir mensagem.",
      500,
      "internal_error"
    );
  }
}
