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
      recordApiMetric("posts.like", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.like", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("post_likes")
      .upsert(
        { post_id: id, user_id: user.id },
        { onConflict: "post_id,user_id", ignoreDuplicates: true }
      );

    if (error) {
      recordApiMetric("posts.like", "client_error", startedAt);
      return jsonError(error.message, 400, "like_failed");
    }

    recordApiMetric("posts.like", "success", startedAt);
    return jsonOk({ post_id: id, liked: true });
  } catch (err) {
    recordApiMetric("posts.like", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao curtir post.",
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
      recordApiMetric("posts.unlike", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.unlike", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", id)
      .eq("user_id", user.id);

    if (error) {
      recordApiMetric("posts.unlike", "error", startedAt);
      return jsonError(error.message, 400, "unlike_failed");
    }

    recordApiMetric("posts.unlike", "success", startedAt);
    return jsonOk({ post_id: id, liked: false });
  } catch (err) {
    recordApiMetric("posts.unlike", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao descurtir post.",
      500,
      "internal_error"
    );
  }
}
