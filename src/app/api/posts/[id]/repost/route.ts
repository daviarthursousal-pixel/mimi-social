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
      recordApiMetric("posts.repost", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.repost", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("post_reposts")
      .upsert(
        { post_id: id, user_id: user.id },
        { onConflict: "post_id,user_id", ignoreDuplicates: true }
      );

    if (error) {
      recordApiMetric("posts.repost", "client_error", startedAt);
      return jsonError(error.message, 400, "repost_failed");
    }

    recordApiMetric("posts.repost", "success", startedAt);
    return jsonOk({ post_id: id, reposted: true });
  } catch (err) {
    recordApiMetric("posts.repost", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao repostar.",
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
      recordApiMetric("posts.unrepost", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.unrepost", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error } = await supabase
      .from("post_reposts")
      .delete()
      .eq("post_id", id)
      .eq("user_id", user.id);

    if (error) {
      recordApiMetric("posts.unrepost", "error", startedAt);
      return jsonError(error.message, 400, "unrepost_failed");
    }

    recordApiMetric("posts.unrepost", "success", startedAt);
    return jsonOk({ post_id: id, reposted: false });
  } catch (err) {
    recordApiMetric("posts.unrepost", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao remover repost.",
      500,
      "internal_error"
    );
  }
}
