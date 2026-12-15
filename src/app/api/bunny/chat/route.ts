import { generateText } from "ai";
import { jsonError, jsonOk, parseJsonBody, recordApiMetric } from "@/lib/api-server";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

const DEFAULT_MODEL = process.env.AI_GATEWAY_MODEL || "google/gemini-2.5-flash-lite";
const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 1000;

function sanitizeMessages(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const clean: IncomingMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (role !== "user" && role !== "assistant") continue;
    if (typeof content !== "string") continue;
    const trimmed = content.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!trimmed) continue;
    clean.push({ role, content: trimmed });
  }
  return clean.slice(-MAX_HISTORY);
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  try {
    const body = await parseJsonBody<{
      messages?: unknown;
      userName?: unknown;
    }>(request);

    const messages = sanitizeMessages(body?.messages);
    if (messages.length === 0 || messages[messages.length - 1]?.role !== "user") {
      recordApiMetric("bunny.chat", "client_error", startedAt);
      return jsonError(
        "Envie uma mensagem válida para conversar com a coelhinha.",
        400,
        "validation_error"
      );
    }

    const userName =
      typeof body?.userName === "string" && body.userName.trim()
        ? body.userName.trim().slice(0, 40)
        : null;

    const instructions = [
      "Você é a Mimi, uma coelhinha fofa e carinhosa com um lacinho rosa na orelha, mascote e IA companheira da rede social 'mimi — seu cantinho na internet'.",
      "Responda sempre em português do Brasil (a menos que a pessoa fale com você em outro idioma).",
      "Seu tom é acolhedor, leve, gentil, divertido e conciso (geralmente 1 a 4 frases curtas, fáceis de ler no cantinho da tela).",
      "Use emojis ou kaomojis fofos com moderação (ex.: ♡, 🌸, ✨, (｡･ω･｡)ﾉ♡), sem exagerar nem parecer robótica.",
      "Você pode conversar sobre qualquer assunto: dia a dia, desabafos gentis, ideias de posts fofos para o mimi, curiosidades, estudos, filmes, músicas ou dar conselhos positivos.",
      userName
        ? `A pessoa conversando com você se chama ${userName}.`
        : "A pessoa está navegando como visitante no mimi.",
    ].join(" ");

    const { text } = await generateText({
      model: DEFAULT_MODEL,
      instructions,
      messages,
      maxOutputTokens: 360,
    });

    const reply = text.trim();
    if (!reply) {
      recordApiMetric("bunny.chat", "error", startedAt);
      return jsonError(
        "A coelhinha ficou sem palavras por um segundinho. Tente de novo!",
        502,
        "empty_reply"
      );
    }

    recordApiMetric("bunny.chat", "success", startedAt);
    return jsonOk({ reply, model: DEFAULT_MODEL });
  } catch (err) {
    recordApiMetric("bunny.chat", "error", startedAt);
    const rawMsg = err instanceof Error ? err.message : "Erro ao conversar com a IA.";
    const needsAuthOrCredit =
      /unauthorized|forbidden|credit|billing|oidc|api.?key|401|402|403/i.test(rawMsg);
    return jsonError(
      needsAuthOrCredit
        ? "A IA da coelhinha precisa de autenticação ou créditos ativos no Vercel AI Gateway para responder."
        : "Não foi possível falar com a coelhinha agora. Tente novamente em instantes.",
      needsAuthOrCredit ? 503 : 502,
      needsAuthOrCredit ? "ai_gateway_unavailable" : "ai_error"
    );
  }
}
