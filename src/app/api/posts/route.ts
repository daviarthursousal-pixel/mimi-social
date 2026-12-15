import {
  createApiContext,
  isUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import {
  fetchFeedPage,
  fetchSinglePost,
  isMissingV2PostColumnError,
} from "@/lib/feed-data";
import { buildQuoteFallbackContent } from "@/lib/quote-fallback";
import {
  computePollExpiresAt,
  extractHashtags,
  isSafeMediaUrl,
  MAX_POST_IMAGES,
  MAX_POST_LENGTH,
} from "@/lib/format";
import type { FeedTab, PollDuration } from "@/types/database";

export async function GET(request: Request) {
  const startedAt = performance.now();
  try {
    const { searchParams } = new URL(request.url);
    const rawTab = searchParams.get("tab") ?? "forYou";
    const tab: FeedTab =
      rawTab === "following" || rawTab === "latest" ? rawTab : "forYou";
    const cursor = searchParams.get("cursor");

    const { supabase, user } = await createApiContext(request);
    if (tab === "following" && !user) {
      recordApiMetric("posts.list", "client_error", startedAt);
      return jsonError(
        "Autenticação obrigatória para o feed 'following'.",
        401,
        "unauthorized"
      );
    }

    const result = await fetchFeedPage(
      supabase,
      tab,
      user?.id ?? null,
      cursor
    );
    recordApiMetric("posts.list", "success", startedAt);
    return jsonOk({ tab, ...result });
  } catch (err) {
    recordApiMetric("posts.list", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao carregar feed.",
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
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const body = await parseJsonBody<{
      content?: string;
      image_urls?: unknown;
      video_url?: unknown;
      quoted_post_id?: unknown;
      poll?: { options?: unknown; duration?: PollDuration };
      draft_id?: string;
    }>(request);

    if (!body) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError("Corpo JSON inválido.", 400, "invalid_json");
    }

    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (content.length > MAX_POST_LENGTH) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError(
        `O conteúdo pode ter no máximo ${MAX_POST_LENGTH} caracteres.`,
        400,
        "validation_error"
      );
    }

    const rawImages = Array.isArray(body.image_urls) ? body.image_urls : [];
    const imageUrls = rawImages.filter(
      (u): u is string => typeof u === "string" && isSafeMediaUrl(u)
    );
    if (rawImages.length !== imageUrls.length) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError("URL de imagem inválida.", 400, "validation_error");
    }
    if (imageUrls.length > MAX_POST_IMAGES) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError(
        `Máximo de ${MAX_POST_IMAGES} imagens por post.`,
        400,
        "validation_error"
      );
    }

    const rawVideo = body.video_url;
    const videoUrl =
      typeof rawVideo === "string" && rawVideo.trim().length > 0
        ? rawVideo.trim()
        : null;
    if (videoUrl && !isSafeMediaUrl(videoUrl)) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError("URL de vídeo inválida.", 400, "validation_error");
    }
    if (videoUrl && imageUrls.length > 0) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError(
        "Cada post aceita imagens ou vídeo, nunca ambos.",
        400,
        "validation_error"
      );
    }

    const rawQuotedId = body.quoted_post_id;
    const quotedPostId =
      typeof rawQuotedId === "string" && isUuid(rawQuotedId)
        ? rawQuotedId
        : null;
    if (rawQuotedId !== undefined && rawQuotedId !== null && !quotedPostId) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError("quoted_post_id inválido.", 400, "validation_error");
    }

    const hasPollInput = Boolean(body.poll && typeof body.poll === "object");
    const pollOptions =
      hasPollInput && Array.isArray(body.poll?.options)
        ? body.poll.options
            .filter((o): o is string => typeof o === "string")
            .map((o) => o.trim())
            .filter(Boolean)
        : [];
    const pollDuration: PollDuration =
      body.poll?.duration === "3d" ||
      body.poll?.duration === "7d" ||
      body.poll?.duration === "none"
        ? body.poll.duration
        : "24h";

    if (hasPollInput) {
      if (imageUrls.length > 0 || videoUrl) {
        recordApiMetric("posts.create", "client_error", startedAt);
        return jsonError(
          "Cada post aceita mídia (imagens/vídeo) ou uma enquete, nunca ambos.",
          400,
          "validation_error"
        );
      }
      if (pollOptions.length < 2 || pollOptions.length > 4) {
        recordApiMetric("posts.create", "client_error", startedAt);
        return jsonError(
          "A enquete precisa ter entre 2 e 4 opções.",
          400,
          "validation_error"
        );
      }
      if (pollOptions.some((opt) => opt.length > 60)) {
        recordApiMetric("posts.create", "client_error", startedAt);
        return jsonError(
          "Cada opção da enquete pode ter no máximo 60 caracteres.",
          400,
          "validation_error"
        );
      }
    }

    if (!content && imageUrls.length === 0 && !videoUrl && !hasPollInput && !quotedPostId) {
      recordApiMetric("posts.create", "client_error", startedAt);
      return jsonError(
        "Informe texto, imagens, vídeo, quote ou enquete para publicar.",
        400,
        "validation_error"
      );
    }

    const hashtags = extractHashtags(content);
    const insertPayload: Record<string, unknown> = {
      author_id: user.id,
      content,
      image_urls: imageUrls,
      hashtags,
      has_poll: hasPollInput,
    };
    if (videoUrl) insertPayload.video_url = videoUrl;
    if (quotedPostId) insertPayload.quoted_post_id = quotedPostId;

    let { data: postRow, error: postErr } = await supabase
      .from("posts")
      .insert(insertPayload)
      .select("id")
      .single();

    if (postErr && isMissingV2PostColumnError(postErr)) {
      if (videoUrl) {
        recordApiMetric("posts.create", "error", startedAt);
        return jsonError(
          "Para publicar vídeos, execute a migração 0005_social_v2.sql no Supabase.",
          400,
          "migration_required"
        );
      }
      if (quotedPostId) {
        const legacyRes = await supabase
          .from("posts")
          .insert({
            author_id: user.id,
            content: buildQuoteFallbackContent(content, quotedPostId),
            image_urls: imageUrls,
            hashtags,
            has_poll: hasPollInput,
          })
          .select("id")
          .single();
        postRow = legacyRes.data;
        postErr = legacyRes.error;
      }
    }

    if (postErr || !postRow) {
      recordApiMetric("posts.create", "error", startedAt);
      return jsonError(
        postErr?.message || "Não foi possível criar o post.",
        400,
        "post_create_failed"
      );
    }

    if (hasPollInput) {
      const { data: pollRow, error: pollErr } = await supabase
        .from("polls")
        .insert({
          post_id: postRow.id,
          expires_at: computePollExpiresAt(pollDuration),
        })
        .select("id")
        .single();

      if (pollErr || !pollRow) {
        recordApiMetric("posts.create", "error", startedAt);
        return jsonError(
          pollErr?.message || "Erro ao criar enquete.",
          500,
          "poll_create_failed"
        );
      }

      const { error: optErr } = await supabase.from("poll_options").insert(
        pollOptions.map((label, position) => ({
          poll_id: pollRow.id,
          label,
          position,
        }))
      );

      if (optErr) {
        recordApiMetric("posts.create", "error", startedAt);
        return jsonError(optErr.message, 500, "poll_options_failed");
      }
    }

    if (typeof body.draft_id === "string" && isUuid(body.draft_id)) {
      await supabase
        .from("drafts")
        .delete()
        .eq("id", body.draft_id)
        .eq("author_id", user.id);
    }

    const post = await fetchSinglePost(supabase, postRow.id, user.id);

    recordApiMetric("posts.create", "success", startedAt);
    return jsonOk({ post }, 201);
  } catch (err) {
    recordApiMetric("posts.create", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao publicar post.",
      500,
      "internal_error"
    );
  }
}
