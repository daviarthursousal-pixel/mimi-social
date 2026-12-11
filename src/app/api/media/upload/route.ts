import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import {
  uploadDmMediaFile,
  uploadMediaFile,
  uploadPostVideoFile,
} from "@/lib/storage";

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("media.upload", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const folderRaw = formData.get("folder");
    const folder =
      folderRaw === "avatars" ||
      folderRaw === "covers" ||
      folderRaw === "dm"
        ? folderRaw
        : "posts";

    if (!(file instanceof File)) {
      recordApiMetric("media.upload", "client_error", startedAt);
      return jsonError(
        "Envie o arquivo no campo multipart 'file'.",
        400,
        "validation_error"
      );
    }

    if (folder === "dm") {
      const uploaded = await uploadDmMediaFile(supabase, user.id, file);
      recordApiMetric("media.upload", "success", startedAt);
      return jsonOk({
        url: uploaded.url,
        mediaType: uploaded.mediaType,
        folder,
      }, 201);
    }

    if (folder === "posts" && file.type.startsWith("video/")) {
      const url = await uploadPostVideoFile(supabase, user.id, file);
      recordApiMetric("media.upload", "success", startedAt);
      return jsonOk({ url, mediaType: "video", folder }, 201);
    }

    const url = await uploadMediaFile(supabase, user.id, folder, file);
    recordApiMetric("media.upload", "success", startedAt);
    return jsonOk({ url, mediaType: "image", folder }, 201);
  } catch (err) {
    recordApiMetric("media.upload", "client_error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Falha no upload.",
      400,
      "upload_failed"
    );
  }
}
