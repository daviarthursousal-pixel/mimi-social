import {
  createApiContext,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import { fetchDrafts } from "@/lib/feed-data";
import {
  isSafeMediaUrl,
  MAX_POST_IMAGES,
  MAX_POST_LENGTH,
} from "@/lib/format";
import type { PollDuration } from "@/types/database";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("drafts.list", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const drafts = await fetchDrafts(supabase, user.id);
    recordApiMetric("drafts.list", "success", startedAt);
    return jsonOk({ drafts });
  } catch (err) {
    recordApiMetric("drafts.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar rascunhos.",
      500,
      "internal_error"
    );
  }
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("drafts.create", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{
      content?: string;
      image_urls?: unknown;
      poll_options?: unknown;
      poll_duration?: PollDuration | null;
    }>(request);

    if (!body) {
      recordApiMetric("drafts.create", "client_error", startedAt);
      return jsonError("Corpo JSON inválido.", 400, "invalid_json");
    }

    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (content.length > MAX_POST_LENGTH) {
      recordApiMetric("drafts.create", "client_error", startedAt);
      return jsonError(
        `Máximo de ${MAX_POST_LENGTH} caracteres.`,
        400,
        "validation_error"
      );
    }

    const imageUrls = Array.isArray(body.image_urls)
      ? body.image_urls.filter(
          (u): u is string => typeof u === "string" && isSafeMediaUrl(u)
        )
      : [];
    if (imageUrls.length > MAX_POST_IMAGES) {
      recordApiMetric("drafts.create", "client_error", startedAt);
      return jsonError(
        `Máximo de ${MAX_POST_IMAGES} imagens.`,
        400,
        "validation_error"
      );
    }

    const pollOptions = Array.isArray(body.poll_options)
      ? body.poll_options
          .filter((o): o is string => typeof o === "string")
          .map((o) => o.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];

    const pollDuration: PollDuration | null =
      body.poll_duration === "24h" ||
      body.poll_duration === "3d" ||
      body.poll_duration === "7d" ||
      body.poll_duration === "none"
        ? body.poll_duration
        : null;

    if (!content && imageUrls.length === 0 && pollOptions.length === 0) {
      recordApiMetric("drafts.create", "client_error", startedAt);
      return jsonError(
        "Informe conteúdo, imagens ou opções de enquete.",
        400,
        "validation_error"
      );
    }

    const { data, error } = await supabase
      .from("drafts")
      .insert({
        author_id: user.id,
        content,
        image_urls: imageUrls,
        poll_options: pollOptions,
        poll_duration: pollDuration,
      })
      .select("*")
      .single();

    if (error || !data) {
      recordApiMetric("drafts.create", "error", startedAt);
      return jsonError(
        error?.message || "Erro ao salvar rascunho.",
        400,
        "draft_create_failed"
      );
    }

    recordApiMetric("drafts.create", "success", startedAt);
    return jsonOk({ draft: data }, 201);
  } catch (err) {
    recordApiMetric("drafts.create", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao criar rascunho.",
      500,
      "internal_error"
    );
  }
}
