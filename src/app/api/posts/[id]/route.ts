import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import { hydratePosts } from "@/lib/feed-data";
import { extractHashtags, MAX_POST_LENGTH } from "@/lib/format";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("posts.get", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    const { data: row, error } = await supabase
      .from("posts")
      .select(
        `
        id,
        author_id,
        content,
        image_urls,
        hashtags,
        has_poll,
        edited_at,
        created_at,
        author:profiles!posts_author_id_fkey (
          id,
          handle,
          display_name,
          avatar_url
        )
      `
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      recordApiMetric("posts.get", "error", startedAt);
      return jsonError(error.message, 500, "post_fetch_failed");
    }
    if (!row) {
      recordApiMetric("posts.get", "client_error", startedAt);
      return jsonError("Post não encontrado.", 404, "not_found");
    }

    const hydrated = await hydratePosts(
      supabase,
      [
        {
          post: row as unknown as Parameters<typeof hydratePosts>[1][number]["post"],
          feed_item_id: `post-${row.id}`,
          sort_time: row.created_at,
          reposted_by: null,
        },
      ],
      user?.id ?? null
    );

    recordApiMetric("posts.get", "success", startedAt);
    return jsonOk({ post: hydrated[0] ?? null });
  } catch (err) {
    recordApiMetric("posts.get", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar post.",
      500,
      "internal_error"
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{ content?: string }>(request);
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (content.length > MAX_POST_LENGTH) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError(
        `O conteúdo pode ter no máximo ${MAX_POST_LENGTH} caracteres.`,
        400,
        "validation_error"
      );
    }

    const { data: existing } = await supabase
      .from("posts")
      .select("id, author_id, image_urls, has_poll")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError("Post não encontrado.", 404, "not_found");
    }
    if (existing.author_id !== user.id) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError(
        "Você só pode editar seus próprios posts.",
        403,
        "forbidden"
      );
    }
    if (
      !content &&
      (!existing.image_urls || existing.image_urls.length === 0) &&
      !existing.has_poll
    ) {
      recordApiMetric("posts.update", "client_error", startedAt);
      return jsonError(
        "O post não pode ficar vazio.",
        400,
        "validation_error"
      );
    }

    const hashtags = extractHashtags(content);
    const editedAt = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from("posts")
      .update({ content, hashtags, edited_at: editedAt })
      .eq("id", id)
      .eq("author_id", user.id)
      .select("id, content, hashtags, edited_at")
      .single();

    if (error || !updated) {
      recordApiMetric("posts.update", "error", startedAt);
      return jsonError(
        error?.message || "Não foi possível atualizar o post.",
        400,
        "post_update_failed"
      );
    }

    recordApiMetric("posts.update", "success", startedAt);
    return jsonOk({ post: updated });
  } catch (err) {
    recordApiMetric("posts.update", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao editar post.",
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
      recordApiMetric("posts.delete", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("posts.delete", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { error, count } = await supabase
      .from("posts")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("author_id", user.id);

    if (error) {
      recordApiMetric("posts.delete", "error", startedAt);
      return jsonError(error.message, 400, "post_delete_failed");
    }
    if (!count) {
      recordApiMetric("posts.delete", "client_error", startedAt);
      return jsonError(
        "Post não encontrado ou sem permissão.",
        404,
        "not_found"
      );
    }

    recordApiMetric("posts.delete", "success", startedAt);
    return jsonOk({ deleted: true, id });
  } catch (err) {
    recordApiMetric("posts.delete", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao excluir post.",
      500,
      "internal_error"
    );
  }
}
