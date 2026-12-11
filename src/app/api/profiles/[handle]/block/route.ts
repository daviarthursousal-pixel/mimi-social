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
      recordApiMetric("profiles.block", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("id, handle")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (!target) {
      recordApiMetric("profiles.block", "client_error", startedAt);
      return jsonError("Perfil não encontrado.", 404, "not_found");
    }
    if (target.id === user.id) {
      recordApiMetric("profiles.block", "client_error", startedAt);
      return jsonError(
        "Você não pode bloquear a si mesmo.",
        400,
        "validation_error"
      );
    }

    const { error } = await supabase
      .from("blocks")
      .upsert(
        { blocker_id: user.id, blocked_id: target.id },
        { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true }
      );

    if (error) {
      recordApiMetric("profiles.block", "error", startedAt);
      return jsonError(error.message, 400, "block_failed");
    }

    recordApiMetric("profiles.block", "success", startedAt);
    return jsonOk({ handle: target.handle, blocked: true });
  } catch (err) {
    recordApiMetric("profiles.block", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao bloquear usuário.",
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
      recordApiMetric("profiles.unblock", "client_error", startedAt);
      return jsonError("Não autenticado.", 401, "unauthorized");
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("id, handle")
      .eq("handle", cleanHandle)
      .maybeSingle();

    if (!target) {
      recordApiMetric("profiles.unblock", "client_error", startedAt);
      return jsonError("Perfil não encontrado.", 404, "not_found");
    }

    const { error } = await supabase
      .from("blocks")
      .delete()
      .eq("blocker_id", user.id)
      .eq("blocked_id", target.id);

    if (error) {
      recordApiMetric("profiles.unblock", "error", startedAt);
      return jsonError(error.message, 400, "unblock_failed");
    }

    recordApiMetric("profiles.unblock", "success", startedAt);
    return jsonOk({ handle: target.handle, blocked: false });
  } catch (err) {
    recordApiMetric("profiles.unblock", "error", startedAt);
    return jsonError(
      err instanceof Error ? err.message : "Erro ao desbloquear.",
      500,
      "internal_error"
    );
  }
}
