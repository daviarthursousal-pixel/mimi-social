import type { PollDuration } from "@/types/database";

export const MAX_POST_LENGTH = 600;
export const MAX_POST_IMAGES = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const PAGE_SIZE = 20;

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export const MIMI_EMOJIS = [
  "🥰",
  "🌷",
  "✨",
  "☁️",
  "💗",
  "🧸",
  "🍓",
  "🌈",
  "🫧",
  "🐰",
  "🌼",
  "💌",
  "🍰",
  "🪷",
  "🦋",
  "💖",
  "🌙",
  "🎀",
];

// Clean inline pastel bunny avatar fallback (no external stock URLs)
export const DEFAULT_AVATAR_URL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffdce9"/>
          <stop offset="55%" stop-color="#ede5ff"/>
          <stop offset="100%" stop-color="#dff4e8"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="60" fill="url(#g)"/>
      <ellipse cx="44" cy="34" rx="8" ry="20" fill="#fff7fb" stroke="#f38db7" stroke-width="2.5"/>
      <ellipse cx="76" cy="34" rx="8" ry="20" fill="#fff7fb" stroke="#f38db7" stroke-width="2.5"/>
      <circle cx="60" cy="70" r="28" fill="#fff7fb" stroke="#f38db7" stroke-width="2.5"/>
      <circle cx="50" cy="67" r="3" fill="#463944"/>
      <circle cx="70" cy="67" r="3" fill="#463944"/>
      <ellipse cx="43" cy="74" rx="4.5" ry="2.5" fill="#ffb8d4"/>
      <ellipse cx="77" cy="74" rx="4.5" ry="2.5" fill="#ffb8d4"/>
      <path d="M56 75q4 4 8 0" fill="none" stroke="#df6396" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`
  );

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function isValidHandle(raw: string): boolean {
  return /^[a-z0-9._]{3,24}$/.test(normalizeHandle(raw));
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_À-ÿ]+)/g) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    const clean = m.slice(1).toLowerCase();
    if (clean.length > 0 && clean.length <= 40) {
      unique.add(clean);
    }
  }
  return Array.from(unique);
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Use apenas imagens JPG, PNG, WebP ou GIF.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `A imagem "${file.name}" precisa ter menos de 5 MB.`;
  }
  return null;
}

export function validateVideoFile(file: File): string | null {
  if (!ALLOWED_VIDEO_TYPES.has(file.type)) {
    return "Use apenas vídeos MP4, WebM ou MOV.";
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return `O vídeo "${file.name}" precisa ter menos de 50 MB.`;
  }
  return null;
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/(?:^|[^a-zA-Z0-9._])@([a-zA-Z0-9._]{3,24})/g) ?? [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const atIdx = raw.indexOf("@");
    const clean = raw.slice(atIdx + 1).toLowerCase();
    if (/^[a-z0-9._]{3,24}$/.test(clean)) {
      unique.add(clean);
    }
  }
  return Array.from(unique);
}

export function textMentionsHandle(text: string, handle: string): boolean {
  if (!text || !handle) return false;
  const clean = handle.toLowerCase();
  return extractMentions(text).includes(clean);
}

export function validateDmMediaFile(
  file: File
): { kind: "image" | "video" } | { error: string } {
  if (ALLOWED_IMAGE_TYPES.has(file.type)) {
    if (file.size > MAX_IMAGE_BYTES) {
      return { error: `A imagem "${file.name}" precisa ter menos de 5 MB.` };
    }
    return { kind: "image" };
  }
  if (ALLOWED_VIDEO_TYPES.has(file.type)) {
    if (file.size > MAX_VIDEO_BYTES) {
      return { error: `O vídeo "${file.name}" precisa ter menos de 50 MB.` };
    }
    return { kind: "video" };
  }
  return {
    error:
      "Use imagens (JPG, PNG, WebP, GIF) ou vídeos (MP4, WebM, MOV).",
  };
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return "agora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `há ${diffDays} d`;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

export function computePollExpiresAt(duration: PollDuration): string | null {
  const now = Date.now();
  if (duration === "24h") return new Date(now + 24 * 3600 * 1000).toISOString();
  if (duration === "3d") return new Date(now + 3 * 24 * 3600 * 1000).toISOString();
  if (duration === "7d") return new Date(now + 7 * 24 * 3600 * 1000).toISOString();
  return null;
}

export function pollExpiryLabel(expiresAt: string | null): {
  expired: boolean;
  text: string;
} {
  if (!expiresAt) {
    return { expired: false, text: "Sem prazo" };
  }
  const msLeft = new Date(expiresAt).getTime() - Date.now();
  if (msLeft <= 0) {
    return { expired: true, text: "Enquete encerrada" };
  }
  const hours = Math.ceil(msLeft / (3600 * 1000));
  if (hours < 24) {
    return { expired: false, text: `Encerra em ${hours} h` };
  }
  const days = Math.ceil(hours / 24);
  return { expired: false, text: `Encerra em ${days} d` };
}

export function computeForYouScore(
  likes: number,
  comments: number,
  reposts: number,
  createdAtIso: string
): number {
  const ageHours = Math.max(
    0,
    (Date.now() - new Date(createdAtIso).getTime()) / (3600 * 1000)
  );
  const engagement = likes + comments * 2 + reposts * 2 + 1;
  return engagement / Math.pow(ageHours + 2, 1.35);
}

export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    url.startsWith("data:image/")
  );
}
