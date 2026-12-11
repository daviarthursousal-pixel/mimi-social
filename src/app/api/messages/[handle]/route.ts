import {
  createApiContext,
  jsonError,
  jsonOk,
  parseJsonBody,
  recordApiMetric,
} from "@/lib/api-server";
import {
  fetchDmPartnerByHandle,
  fetchThreadMessages,
  isMissingDmMediaColumnError,
  isMissingDmTableError,
  markThreadAsRead,
} from "@/lib/dm-data";
import { isSafeMediaUrl } from "@/lib/format";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const startedAt = performance.now();
  try {
    const { handle } = await params;
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("messages.thread.get", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const partner = await fetchDmPartnerByHandle(supabase, handle);
    if (!partner) {
      recordApiMetric("messages.thread.get", "client_error", startedAt);
      return jsonError(`Perfil @${handle} não encontrado.`, 404, "not_found");
    }

    const res = await fetchThreadMessages(supabase, user.id, partner.id);
    if (res.missingSchema) {
      recordApiMetric("messages.thread.get", "client_error", startedAt);
      return jsonError(
        "Tabela direct_messages ausente. Execute a migração 0003_replies_and_dm.sql.",
        503,
        "schema_not_migrated"
      );
    }

    const markRead =
      new URL(request.url).searchParams.get("markRead") !== "false";
    if (
      markRead &&
      res.messages.some((m) => m.sender_id === partner.id && !m.read_at)
    ) {
      await markThreadAsRead(supabase, user.id, partner.id);
    }

    recordApiMetric("messages.thread.get", "success", startedAt);
    return jsonOk({ partner, messages: res.messages });
  } catch (err) {
    recordApiMetric("messages.thread.get", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao buscar mensagens.",
      500,
      "internal_error"
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const startedAt = performance.now();
  try {
    const { handle } = await params;
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const partner = await fetchDmPartnerByHandle(supabase, handle);
    if (!partner) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(`Perfil @${handle} não encontrado.`, 404, "not_found");
    }
    if (partner.id === user.id) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(
        "Você não pode enviar mensagem privada para si mesmo.",
        400,
        "validation_error"
      );
    }

    const body = await parseJsonBody<{
      content?: string;
      media_url?: string | null;
      media_type?: "image" | "video" | null;
    }>(request);

    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (content.length > 1000) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(
        "A mensagem pode ter no máximo 1000 caracteres.",
        400,
        "validation_error"
      );
    }

    const mediaUrl =
      typeof body?.media_url === "string" ? body.media_url.trim() : null;
    const mediaType =
      body?.media_type === "image" || body?.media_type === "video"
        ? body.media_type
        : null;

    if ((mediaUrl && !mediaType) || (!mediaUrl && mediaType)) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(
        "media_url e media_type devem ser enviados juntos ('image' ou 'video').",
        400,
        "validation_error"
      );
    }
    if (mediaUrl && !isSafeMediaUrl(mediaUrl)) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError("media_url inválida.", 400, "validation_error");
    }
    if (!content && !mediaUrl) {
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(
        "Informe content ou media_url + media_type.",
        400,
        "validation_error"
      );
    }

    const payload: {
      sender_id: string;
      recipient_id: string;
      content: string;
      media_url?: string;
      media_type?: "image" | "video";
    } = {
      sender_id: user.id,
      recipient_id: partner.id,
      content,
    };
    if (mediaUrl && mediaType) {
      payload.media_url = mediaUrl;
      payload.media_type = mediaType;
    }

    const selectCols = mediaUrl
      ? "id, sender_id, recipient_id, content, media_url, media_type, read_at, created_at"
      : "id, sender_id, recipient_id, content, read_at, created_at";

    const { data, error } = await supabase
      .from("direct_messages")
      .insert(payload)
      .select(selectCols)
      .single();

    if (error || !data) {
      if (isMissingDmTableError(error)) {
        recordApiMetric("messages.send", "client_error", startedAt);
        return jsonError(
          "Execute a migração 0003_replies_and_dm.sql no Supabase.",
          503,
          "schema_not_migrated"
        );
      }
      if (isMissingDmMediaColumnError(error)) {
        recordApiMetric("messages.send", "client_error", startedAt);
        return jsonError(
          "Execute a migração 0004_dm_media.sql no Supabase para mídia em DMs.",
          503,
          "schema_not_migrated"
        );
      }
      recordApiMetric("messages.send", "client_error", startedAt);
      return jsonError(
        error?.message || "Não foi possível enviar a mensagem.",
        400,
        "dm_send_failed"
      );
    }

    recordApiMetric("messages.send", "success", startedAt);
    return jsonOk({ message: data }, 201);
  } catch (err) {
    recordApiMetric("messages.send", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao enviar mensagem.",
      500,
      "internal_error"
    );
  }
}
