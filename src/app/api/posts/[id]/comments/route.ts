import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchPostComments } from "@/lib/feed-data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("comments.list", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase } = await createApiContext(request);
    const comments = await fetchPostComments(supabase, id);
    recordApiMetric("comments.list", "success", startedAt);
    return jsonOk({ comments });
  } catch (err) {
    recordApiMetric("comments.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar comentários.",
      500,
      "internal_error"
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      recordApiMetric("comments.create", "client_error", startedAt);
      return jsonError("ID de post inválido.", 400, "invalid_id");
    }

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("comments.create", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{
      content?: string;
      parent_id?: string | null;
    }>(request);

    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!content || content.length > 400) {
      recordApiMetric("comments.create", "client_error", startedAt);
      return jsonError(
        "O comentário deve ter entre 1 e 400 caracteres.",
        400,
        "validation_error"
      );
    }

    const parentId =
      typeof body?.parent_id === "string" && body.parent_id.trim()
        ? body.parent_id.trim()
        : null;
    if (parentId && !isUuid(parentId)) {
      recordApiMetric("comments.create", "client_error", startedAt);
      return jsonError("parent_id inválido.", 400, "invalid_id");
    }

    const payload: {
      post_id: string;
      author_id: string;
      content: string;
      parent_id?: string;
    } = {
      post_id: id,
      author_id: user.id,
      content,
    };
    if (parentId) {
      payload.parent_id = parentId;
    }

    const selectCols = parentId
      ? "id, post_id, author_id, parent_id, content, created_at, author:profiles!post_comments_author_id_fkey(id, handle, display_name, avatar_url)"
      : "id, post_id, author_id, content, created_at, author:profiles!post_comments_author_id_fkey(id, handle, display_name, avatar_url)";

    const { data, error } = await supabase
      .from("post_comments")
      .insert(payload)
      .select(selectCols)
      .single();

    if (error || !data) {
      recordApiMetric("comments.create", "client_error", startedAt);
      return jsonError(
        error?.message || "Não foi possível publicar comentário.",
        400,
        "comment_create_failed"
      );
    }

    recordApiMetric("comments.create", "success", startedAt);
    return jsonOk(
      {
        comment: {
          ...(data as unknown as Record<string, unknown>),
          parent_id:
            (data as unknown as { parent_id?: string | null }).parent_id ??
            parentId,
        },
      },
      201
    );
  } catch (err) {
    recordApiMetric("comments.create", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao comentar.",
      500,
      "internal_error"
    );
  }
}
