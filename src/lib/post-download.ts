import type { PostView } from "@/types/database";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function fetchMediaBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

export async function downloadPostAsCardPng(post: PostView): Promise<void> {
  const width = 920;
  const pad = 48;
  const maxTextWidth = width - pad * 2;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas não suportado neste dispositivo.");
  }

  ctx.font = "500 28px system-ui, -apple-system, sans-serif";
  const bodyText = post.content.trim() || (post.quoted_post ? "Citou um post" : "Post na Mimi");
  const lines = wrapTextLines(ctx, bodyText, maxTextWidth, 12);

  const quoteLines = post.quoted_post?.content
    ? wrapTextLines(ctx, post.quoted_post.content, maxTextWidth - 36, 4)
    : [];

  const quoteBoxHeight = post.quoted_post ? 68 + quoteLines.length * 30 : 0;
  const mediaHintHeight =
    post.image_urls.length > 0 || post.video_url ? 44 : 0;
  const height = Math.max(
    420,
    180 + lines.length * 38 + quoteBoxHeight + mediaHintHeight + 90,
  );

  canvas.width = width;
  canvas.height = height;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#fff5fb");
  grad.addColorStop(0.55, "#ffffff");
  grad.addColorStop(1, "#f7efff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#f2cde0";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.fillStyle = "#5a4254";
  ctx.font = "700 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(post.author.display_name, pad, 84);

  ctx.fillStyle = "#d95f97";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(`@${post.author.handle}`, pad, 118);

  ctx.fillStyle = "#4b3847";
  ctx.font = "500 28px system-ui, -apple-system, sans-serif";
  let y = 178;
  for (const line of lines) {
    ctx.fillText(line, pad, y);
    y += 38;
  }

  if (post.quoted_post) {
    y += 12;
    ctx.fillStyle = "#fff7fb";
    ctx.strokeStyle = "#ecc5d9";
    ctx.lineWidth = 2;
    ctx.fillRect(pad, y, maxTextWidth, quoteBoxHeight - 12);
    ctx.strokeRect(pad, y, maxTextWidth, quoteBoxHeight - 12);

    ctx.fillStyle = "#b94b7d";
    ctx.font = "700 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `Citando ${post.quoted_post.author.display_name} (@${post.quoted_post.author.handle})`,
      pad + 18,
      y + 34,
    );

    ctx.fillStyle = "#6c5366";
    ctx.font = "500 21px system-ui, -apple-system, sans-serif";
    let qy = y + 66;
    for (const qline of quoteLines) {
      ctx.fillText(qline, pad + 18, qy);
      qy += 28;
    }
    y += quoteBoxHeight;
  }

  if (post.video_url) {
    y += 18;
    ctx.fillStyle = "#8a6d82";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText("Anexo: vídeo publicado na Mimi", pad, y + 12);
  } else if (post.image_urls.length > 0) {
    y += 18;
    ctx.fillStyle = "#8a6d82";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `Anexo: ${post.image_urls.length} imagem(ns) na Mimi`,
      pad,
      y + 12,
    );
  }

  ctx.fillStyle = "#a2859a";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(`mimi-social.vercel.app/p/${post.id.slice(0, 8)}`, pad, height - 42);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) {
    throw new Error("Não foi possível gerar a imagem do post.");
  }
  triggerBlobDownload(blob, `mimi-${post.author.handle}-${post.id.slice(0, 6)}.png`);
}

export async function downloadPostToDevice(post: PostView): Promise<"media" | "card"> {
  if (post.video_url) {
    const blob = await fetchMediaBlob(post.video_url);
    if (blob) {
      const ext = blob.type.includes("webm")
        ? "webm"
        : blob.type.includes("quicktime")
          ? "mov"
          : "mp4";
      triggerBlobDownload(blob, `mimi-video-${post.author.handle}.${ext}`);
      return "media";
    }
  }

  if (post.image_urls.length > 0) {
    let downloadedAny = false;
    for (let i = 0; i < post.image_urls.length; i += 1) {
      const blob = await fetchMediaBlob(post.image_urls[i]);
      if (blob) {
        const ext = blob.type.includes("png")
          ? "png"
          : blob.type.includes("webp")
            ? "webp"
            : blob.type.includes("gif")
              ? "gif"
              : "jpg";
        triggerBlobDownload(
          blob,
          `mimi-${post.author.handle}-${i + 1}.${ext}`,
        );
        downloadedAny = true;
      }
    }
    if (downloadedAny) {
      return "media";
    }
  }

  await downloadPostAsCardPng(post);
  return "card";
}
