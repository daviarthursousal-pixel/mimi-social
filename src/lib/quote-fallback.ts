import { MAX_POST_LENGTH } from "@/lib/format";

const QUOTE_TOKEN_MATCH_RE =
  /\[\[quote:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]\]/i;
const QUOTE_TOKEN_STRIP_RE =
  /\s*\[\[quote:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]\]\s*/gi;

export function buildQuoteFallbackContent(
  content: string,
  quotedPostId: string
): string {
  const token = `[[quote:${quotedPostId}]]`;
  const trimmed = content.trim();
  if (!trimmed) {
    return token;
  }

  const separator = "\n";
  const maxBodyLength = MAX_POST_LENGTH - separator.length - token.length;
  const boundedBody =
    trimmed.length > maxBodyLength
      ? `${trimmed.slice(0, Math.max(0, maxBodyLength - 1)).trimEnd()}…`
      : trimmed;

  return `${boundedBody}${separator}${token}`;
}

export function extractQuoteFromContent(
  content: string,
  existingQuotedId?: string | null
): {
  cleanContent: string;
  quotedPostId: string | null;
  usedContentToken: boolean;
} {
  const match = QUOTE_TOKEN_MATCH_RE.exec(content);
  const tokenId = match?.[1] ?? null;
  const cleanContent = tokenId
    ? content.replace(QUOTE_TOKEN_STRIP_RE, " ").trim()
    : content;

  return {
    cleanContent,
    quotedPostId: existingQuotedId ?? tokenId,
    usedContentToken: Boolean(!existingQuotedId && tokenId),
  };
}
