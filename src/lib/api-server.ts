import { NextResponse } from "next/server";
import { createClient as createSupabaseJsClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { metric } from "@vercel/functions";
import { createClient as createCookieServerClient } from "@/lib/supabase/server";

export interface ApiContext {
  supabase: SupabaseClient;
  user: User | null;
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(
  message: string,
  status = 400,
  code = "bad_request",
  details?: unknown
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export function recordApiMetric(
  route: string,
  outcome: "success" | "client_error" | "error",
  startedAt: number
): void {
  try {
    metric("mimi.api.requests", 1, { route, outcome });
    metric("mimi.api.duration_ms", Math.round(performance.now() - startedAt), {
      route,
      outcome,
    });
  } catch {
    // Ignore metric emission errors outside supported runtimes
  }
}

export async function createApiContext(request?: Request): Promise<ApiContext> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não configuradas."
    );
  }

  const authHeader = request?.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim();

  if (bearerToken) {
    const supabase = createSupabaseJsClient(url, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser(bearerToken);
    return { supabase, user: user ?? null };
  }

  const supabase = await createCookieServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user: user ?? null };
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  request: Request
): Promise<T | null> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return null;
    }
    return body as T;
  } catch {
    return null;
  }
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}
