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
      recordApiMetric("polls.vote", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("polls.vote", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{ option_id?: string }>(request);
    const optionId =
      typeof body?.option_id === "string" ? body.option_id.trim() : "";
    if (!isUuid(optionId)) {
      recordApiMetric("polls.vote", "client_error", startedAt);
      return jsonError("option_id inválido.", 400, "validation_error");
    }

    const { data: poll } = await supabase
      .from("polls")
      .select("id")
      .eq("post_id", id)
      .maybeSingle();

    if (!poll) {
      recordApiMetric("polls.vote", "client_error", startedAt);
      return jsonError(
        "Enquete não encontrada para este post.",
        404,
        "not_found"
      );
    }

    const { error } = await supabase.from("poll_votes").insert({
      poll_id: poll.id,
      option_id: optionId,
      user_id: user.id,
    });

    if (error) {
      recordApiMetric("polls.vote", "client_error", startedAt);
      return jsonError(error.message, 400, "vote_failed");
    }

    recordApiMetric("polls.vote", "success", startedAt);
    return jsonOk({ post_id: id, poll_id: poll.id, option_id: optionId }, 201);
  } catch (err) {
    recordApiMetric("polls.vote", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao votar na enquete.",
      500,
      "internal_error"
    );
  }
}
