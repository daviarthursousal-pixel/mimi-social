import type { SupabaseClient } from "@supabase/supabase-js";
import {
  validateDmMediaFile,
  validateImageFile,
  validateVideoFile,
} from "@/lib/format";

export async function uploadMediaFile(
  supabase: SupabaseClient,
  userId: string,
  folder: "posts" | "avatars" | "covers",
  file: File
): Promise<string> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const safeExt = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext)
    ? ext
    : "png";
  const filePath = `${userId}/${folder}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage
    .from("media")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (error) {
    throw new Error(`Falha ao enviar imagem: ${error.message}`);
  }

  const { data } = supabase.storage.from("media").getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadPostVideoFile(
  supabase: SupabaseClient,
  userId: string,
  file: File
): Promise<string> {
  const validationError = validateVideoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
  const safeExt = ["mp4", "webm", "mov"].includes(ext) ? ext : "mp4";
  const filePath = `${userId}/posts/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage
    .from("media")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (error) {
    throw new Error(`Falha ao enviar vídeo: ${error.message}`);
  }

  const { data } = supabase.storage.from("media").getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadDmMediaFile(
  supabase: SupabaseClient,
  userId: string,
  file: File
): Promise<{ url: string; mediaType: "image" | "video" }> {
  const check = validateDmMediaFile(file);
  if ("error" in check) {
    throw new Error(check.error);
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const allowedExt =
    check.kind === "video"
      ? ["mp4", "webm", "mov"]
      : ["jpg", "jpeg", "png", "webp", "gif"];
  const safeExt = allowedExt.includes(ext)
    ? ext
    : check.kind === "video"
    ? "mp4"
    : "png";

  const filePath = `${userId}/dm/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${safeExt}`;

  const { error } = await supabase.storage
    .from("media")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (error) {
    throw new Error(`Falha ao enviar arquivo: ${error.message}`);
  }

  const { data } = supabase.storage.from("media").getPublicUrl(filePath);
  return { url: data.publicUrl, mediaType: check.kind };
}
