import { jsonOk } from "@/lib/api-server";

export async function GET() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  );

  return jsonOk({
    service: "mimi-social-api",
    version: "1.0.0",
    status: configured ? "ready" : "misconfigured",
    supabaseConfigured: configured,
    timestamp: new Date().toISOString(),
  });
}
