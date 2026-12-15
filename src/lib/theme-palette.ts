export interface GradientInput {
  grad1: string;
  grad2: string;
  grad3: string;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function parseHex(hex: string): Rgb {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 241, g: 133, b: 177 };
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 336, s: 0, l: l * 100 };

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;

  return { h: Math.round(h * 360), s: s * 100, l: l * 100 };
}

function hslToCss(h: number, s: number, l: number, alpha?: number): string {
  const hh = ((Math.round(h) % 360) + 360) % 360;
  const ss = Math.round(clamp(s, 0, 100));
  const ll = Math.round(clamp(l, 0, 100));
  if (typeof alpha === "number") {
    return `hsla(${hh}, ${ss}%, ${ll}%, ${clamp(alpha, 0, 1).toFixed(2)})`;
  }
  return `hsl(${hh}, ${ss}%, ${ll}%)`;
}

/**
 * Picks the dominant hue and saturation from the user's 3 gradient colors.
 * Uses chroma + saturation with a slight bias toward grad1 so preset and
 * custom choices immediately steer the whole site's accent and typography tint.
 */
function pickDominantHsl(gradient: GradientInput): Hsl {
  const stops = [gradient.grad1, gradient.grad2, gradient.grad3].map((hex) => {
    const rgb = parseHex(hex);
    const hsl = rgbToHsl(rgb);
    const chroma = (Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b)) / 255;
    return { hsl, chroma };
  });

  // Prefer grad1 whenever it carries a real hue so preset & custom primary colors
  // directly drive the whole site's typography and accents; fall back only for neutrals.
  const first = stops[0];
  if (first && (first.chroma >= 0.03 || first.hsl.s >= 18)) {
    return first.hsl;
  }

  stops.sort((a, b) => b.chroma - a.chroma);
  const best = stops[0];
  if (!best || best.chroma < 0.025) {
    return { h: 336, s: 18, l: 55 };
  }
  return best.hsl;
}

/**
 * Yellow/lime/cyan hues (42°–185°) look perceptually much brighter than
 * rose/violet hues at the same HSL lightness, so we darken their accent
 * lightness in light mode to guarantee readable white button labels & links.
 */
function perceptualAccentLightness(h: number): number {
  const hue = ((h % 360) + 360) % 360;
  if (hue >= 42 && hue <= 185) return 34;
  if (hue > 185 && hue <= 210) return 38;
  return 44;
}

export function buildDynamicPaletteVars(
  gradient: GradientInput,
  theme: "light" | "dark"
): Record<string, string> {
  const dom = pickDominantHsl(gradient);
  const h = dom.h;
  const baseSat = clamp(dom.s, 22, 86);
  const isNeutral = dom.s < 12;
  const accentSat = isNeutral ? 28 : clamp(baseSat, 52, 74);
  const softSat = isNeutral ? 18 : clamp(baseSat, 42, 70);

  const g2 = rgbToHsl(parseHex(gradient.grad2));
  const g3 = rgbToHsl(parseHex(gradient.grad3));
  const h2 = g2.s >= 10 ? g2.h : (h + 24) % 360;
  const h3 = g3.s >= 10 ? g3.h : (h + 48) % 360;

  if (theme === "dark") {
    const accentDarkL = 72;
    const btnEndL = perceptualAccentLightness(h) + 2;
    const btnStartL = btnEndL + 11;

    return {
      "--pink": hslToCss(h, accentSat, accentDarkL),
      "--pink-dark": hslToCss(h, clamp(accentSat + 4, 30, 90), 75),
      "--pink-soft": hslToCss(h, accentSat, 66, 0.17),
      "--accent-grad-start": hslToCss(h, clamp(accentSat, 40, 82), btnStartL),
      "--accent-grad-end": hslToCss(h, clamp(accentSat, 42, 85), btnEndL),
      "--ink": hslToCss(h, isNeutral ? 12 : 42, 94),
      "--muted": hslToCss(h, isNeutral ? 10 : 26, 74),
      "--footer-ink": hslToCss(h, isNeutral ? 10 : 28, 78),
      "--line": hslToCss(h, accentSat, 72, 0.22),
      "--bg": hslToCss(h, isNeutral ? 10 : 26, 9),
      "--topbar-bg": hslToCss(h, isNeutral ? 12 : 28, 12),
      "--lace-shadow": "rgba(0, 0, 0, 0.34)",
      "--glass-bg": hslToCss(h, isNeutral ? 12 : 26, 14, 0.94),
      "--glass-strong": hslToCss(h, isNeutral ? 12 : 28, 15),
      "--glass-border": hslToCss(h, accentSat, 72, 0.24),
      "--tab-bar-bg": hslToCss(h, isNeutral ? 12 : 26, 13, 0.92),
      "--tab-active-bg": hslToCss(h, isNeutral ? 14 : 30, 22),
      "--surface-subtle": hslToCss(h, isNeutral ? 14 : 28, 19, 0.88),
      "--surface-input": hslToCss(h, isNeutral ? 12 : 26, 18, 0.92),
      "--hover-tint": hslToCss(h, accentSat, 70, 0.16),
      "--focus-ring": hslToCss(h, accentSat, 70, 0.22),
      "--shadow": `0 18px 40px rgba(4, 2, 10, 0.46), 0 4px 12px ${hslToCss(h, accentSat, 55, 0.08)}`,
      "--shadow-accent": `0 6px 16px ${hslToCss(h, accentSat, 40, 0.34)}`,
      "--inner-highlight": `inset 0 1px 0 ${hslToCss(h, 45, 92, 0.08)}`,
      "--welcome-bg": `linear-gradient(125deg, ${hslToCss(h, 34, 18, 0.95)}, ${hslToCss(h2, 30, 17, 0.95)} 58%, ${hslToCss(h3, 28, 16, 0.95)})`,
      "--icon-tint": hslToCss(h, accentSat, 72, 0.15),
      "--icon-tint-lav": hslToCss(h2, softSat, 72, 0.15),
      "--icon-tint-warm": hslToCss(h3, softSat, 72, 0.16),
      "--crest-ribbon": hslToCss(h, 40, 26),
      "--crest-ribbon-tail": hslToCss(h, 36, 21),
      "--crest-gold": hslToCss(h3, 72, 74),
      "--crest-lav": hslToCss(h2, 70, 76),
      "--pattern-dot-1": hslToCss(h, 55, 90, 0.07),
      "--pattern-dot-2": hslToCss(h, accentSat, 72, 0.08),
      "--pattern-gingham": hslToCss(h, 55, 88, 0.04),
      "--pattern-grid": hslToCss(h, accentSat, 72, 0.14),
    };
  }

  const strongL = perceptualAccentLightness(h);
  const startL = clamp(strongL + 15, 48, 63);

  return {
    "--pink": hslToCss(h, accentSat, 66),
    "--pink-dark": hslToCss(h, clamp(accentSat + 4, 32, 86), strongL),
    "--pink-soft": hslToCss(h, softSat, 94),
    "--accent-grad-start": hslToCss(h, clamp(accentSat, 42, 86), startL),
    "--accent-grad-end": hslToCss(h, clamp(accentSat + 4, 44, 88), strongL),
    "--ink": hslToCss(h, isNeutral ? 10 : 38, 21),
    "--muted": hslToCss(h, isNeutral ? 10 : 24, 40),
    "--footer-ink": hslToCss(h, isNeutral ? 10 : 26, 36),
    "--line": hslToCss(h, softSat, 78, 0.58),
    "--bg": hslToCss(h, isNeutral ? 10 : 60, 98),
    "--topbar-bg": hslToCss(h, isNeutral ? 12 : 62, 99),
    "--lace-shadow": hslToCss(h, 38, 38, 0.12),
    "--glass-bg": hslToCss(h, isNeutral ? 12 : 55, 99, 0.94),
    "--glass-strong": hslToCss(h, isNeutral ? 12 : 60, 99),
    "--glass-border": hslToCss(h, softSat, 82, 0.68),
    "--tab-bar-bg": hslToCss(h, isNeutral ? 12 : 58, 96, 0.92),
    "--tab-active-bg": hslToCss(h, isNeutral ? 12 : 62, 99),
    "--surface-subtle": hslToCss(h, isNeutral ? 12 : 58, 97, 0.88),
    "--surface-input": hslToCss(h, isNeutral ? 12 : 56, 98, 0.94),
    "--hover-tint": hslToCss(h, softSat, 93),
    "--focus-ring": hslToCss(h, accentSat, 60, 0.18),
    "--shadow": `0 12px 32px ${hslToCss(h, 34, 42, 0.08)}, 0 2px 8px ${hslToCss(h, accentSat, 50, 0.05)}`,
    "--shadow-accent": `0 6px 16px ${hslToCss(h, accentSat, 48, 0.24)}`,
    "--inner-highlight": "inset 0 1px 0 rgba(255, 255, 255, 0.96)",
    "--welcome-bg": `linear-gradient(125deg, ${hslToCss(h, 68, 97, 0.97)}, ${hslToCss(h2, 62, 97, 0.96)} 58%, ${hslToCss(h3, 62, 97, 0.96)})`,
    "--icon-tint": hslToCss(h, accentSat, 66, 0.15),
    "--icon-tint-lav": hslToCss(h2, softSat, 68, 0.15),
    "--icon-tint-warm": hslToCss(h3, softSat, 65, 0.17),
    "--crest-ribbon": hslToCss(h, 76, 91),
    "--crest-ribbon-tail": hslToCss(h, 76, 87),
    "--crest-gold": hslToCss(h3, 74, 79),
    "--crest-lav": hslToCss(h2, 68, 84),
    "--pattern-dot-1": "rgba(255, 255, 255, 0.68)",
    "--pattern-dot-2": hslToCss(h, accentSat, 65, 0.14),
    "--pattern-gingham": "rgba(255, 255, 255, 0.36)",
    "--pattern-grid": hslToCss(h, 32, 52, 0.18),
  };
}
