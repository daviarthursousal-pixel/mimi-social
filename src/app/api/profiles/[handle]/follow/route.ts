import {
  createApiContext,
  jsonError,
  jsonOk,
  recordApiMetric,
} from "@/lib/api-server";
import { normalizeHandle } from "@/lib/format";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const startedAt = performance.now();
  try {
    const { handle } = await params;
    const cleanHandle = normalizeHandle(handle);

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("profiles.follow", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("id, handle")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (!target) {
      recordApiMetric("profiles.follow", "client_error", startedAt);
      return jsonError("Perfil não encontrado.", 404, "not_found");
    }
    if (target.id === user.id) {
      recordApiMetric("profiles.follow", "client_error", startedAt);
      return jsonError("Você não pode seguir a si mesmo.", 400, "validation_error");
    }

    const { error } = await supabase
      .from("follows")
      .upsert(
        { follower_id: user.id, following_id: target.id },
        { onConflict: "follower_id,following_id", ignoreDuplicates: true }
      );

    if (error) {
      recordApiMetric("profiles.follow", "error", startedAt);
      return jsonError(error.message, 400, "follow_failed");
    }

    recordApiMetric("profiles.follow", "success", startedAt);
    return jsonOk({ handle: target.handle, following: true });
  } catch (err) {
    recordApiMetric("profiles.follow", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao seguir usuário.",
      500,
      "internal_error"
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const startedAt = performance.now();
  try {
    const { handle } = await params;
    const cleanHandle = normalizeHandle(handle);

    const { supabase, user } = await createApiContext(request);
    if (!user) {
      recordApiMetric("profiles.unfollow", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("id, handle")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (!target) {
      recordApiMetric("profiles.unfollow", "client_error", startedAt);
      return jsonError("Perfil não encontrado.", 404, "not_found");
    }

    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", target.id);

    if (error) {
      recordApiMetric("profiles.unfollow", "error", startedAt);
      return jsonError(error.message, 400, "unfollow_failed");
    }

    recordApiMetric("profiles.unfollow", "success", startedAt);
    return jsonOk({ handle: target.handle, following: false });
  } catch (err) {
    recordApiMetric("profiles.unfollow", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao deixar de seguir.",
      500,
      "internal_error"
    );
  }
}
