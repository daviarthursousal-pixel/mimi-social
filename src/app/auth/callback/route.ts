import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError =
    searchParams.get("error_description") || searchParams.get("error");
  const next = searchParams.get("next") ?? "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const appRedirect = searchParams.get("app_redirect") === "1";

  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  const baseUrl =
    !isLocalEnv && forwardedHost ? `https://${forwardedHost}` : origin;

  if (appRedirect) {
    const deepParams = new URLSearchParams();
    if (code) deepParams.set("code", code);
    if (oauthError) deepParams.set("error_description", oauthError);
    if (safeNext !== "/") deepParams.set("next", safeNext);
    const deepLink = `mimi://auth/callback?${deepParams.toString()}`;
    const safeDeepJson = JSON.stringify(deepLink);
    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Voltando para o mimi...</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; font-family:system-ui,sans-serif; background:#fff5fa; color:#463944; text-align:center; padding:24px; }
    .box { background:#fff; border:1px solid #f2dae7; border-radius:20px; padding:24px; max-width:340px; box-shadow:0 12px 32px rgba(116,66,97,.1); }
    a { display:inline-block; margin-top:14px; padding:11px 20px; border-radius:999px; background:linear-gradient(135deg,#f698bf,#df6396); color:#fff; text-decoration:none; font-weight:700; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Quase lá!</h2>
    <p>Voltando para o aplicativo mimi para finalizar seu login...</p>
    <a id="openBtn" href="${deepLink.replace(/"/g, "&quot;")}">Abrir no mimi</a>
  </div>
  <script>window.location.replace(${safeDeepJson});</script>
</body>
</html>`;
    return new NextResponse(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (oauthError) {
    return NextResponse.redirect(
      `${baseUrl}/?authError=${encodeURIComponent(oauthError)}`
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey) {
    return NextResponse.redirect(
      `${baseUrl}/?authError=${encodeURIComponent(
        "Variáveis do Supabase não encontradas em .env.local."
      )}`
    );
  }

  if (code) {
    const cookieStore = await cookies();
    const response = NextResponse.redirect(`${baseUrl}${safeNext}`);

    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return response;
    }

    return NextResponse.redirect(
      `${baseUrl}/?authError=${encodeURIComponent(error.message)}`
    );
  }

  return NextResponse.redirect(`${baseUrl}/?authError=missing_code`);
}
