import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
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
      recordApiMetric("posts.save", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.save", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("saved_posts")
      .upsert(
        { post_id: id, user_id: user.id },
        { onConflict: "post_id,user_id", ignoreDuplicates: true }
      );

    if (error) {
      recordApiMetric("posts.save", "client_error", startedAt);
      return jsonError(error.message, 400, "save_failed");
    }

    recordApiMetric("posts.save", "success", startedAt);
    return jsonOk({ post_id: id, saved: true });
  } catch (err) {
    recordApiMetric("posts.save", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao salvar post.",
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
      recordApiMetric("posts.unsave", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.unsave", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("saved_posts")
      .delete()
      .eq("post_id", id)
      .eq("user_id", user.id);

    if (error) {
      recordApiMetric("posts.unsave", "error", startedAt);
      return jsonError(error.message, 400, "unsave_failed");
    }

    recordApiMetric("posts.unsave", "success", startedAt);
    return jsonOk({ post_id: id, saved: false });
  } catch (err) {
    recordApiMetric("posts.unsave", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao remover dos salvos.",
      500,
      "internal_error"
    );
  }
}
