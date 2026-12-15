"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMimi } from "@/components/MimiContext";

interface BgStar {
  top: string;
  left: string;
  size: number;
  delay: number;
  duration: number;
  depth: number;
  tint: "pink" | "lav" | "gold";
}

const BG_STARS: BgStar[] = [
  { top: "8%", left: "6%", size: 18, delay: 0.1, duration: 4.6, depth: 0.5, tint: "pink" },
  { top: "14%", left: "22%", size: 12, delay: 1.2, duration: 5.4, depth: 0.8, tint: "gold" },
  { top: "11%", left: "78%", size: 16, delay: 0.5, duration: 4.9, depth: 0.6, tint: "lav" },
  { top: "19%", left: "91%", size: 20, delay: 1.8, duration: 5.8, depth: 0.9, tint: "pink" },
  { top: "28%", left: "12%", size: 14, delay: 0.8, duration: 5.1, depth: 0.7, tint: "lav" },
  { top: "33%", left: "86%", size: 13, delay: 2.1, duration: 4.4, depth: 0.5, tint: "gold" },
  { top: "42%", left: "4%", size: 21, delay: 0.4, duration: 6.2, depth: 1.0, tint: "gold" },
  { top: "49%", left: "94%", size: 16, delay: 1.5, duration: 5.0, depth: 0.7, tint: "pink" },
  { top: "58%", left: "16%", size: 15, delay: 2.4, duration: 5.5, depth: 0.6, tint: "pink" },
  { top: "63%", left: "82%", size: 19, delay: 0.9, duration: 6.0, depth: 0.9, tint: "lav" },
  { top: "74%", left: "8%", size: 13, delay: 1.7, duration: 4.7, depth: 0.8, tint: "lav" },
  { top: "79%", left: "89%", size: 17, delay: 0.3, duration: 5.3, depth: 0.6, tint: "gold" },
  { top: "88%", left: "24%", size: 16, delay: 2.0, duration: 5.6, depth: 0.7, tint: "gold" },
  { top: "90%", left: "72%", size: 14, delay: 1.1, duration: 4.8, depth: 0.5, tint: "pink" },
  { top: "24%", left: "48%", size: 11, delay: 0.7, duration: 5.2, depth: 0.4, tint: "gold" },
  { top: "69%", left: "53%", size: 12, delay: 1.9, duration: 5.7, depth: 0.4, tint: "pink" },
];

export function useSpatialTilt(
  scopeRef: React.RefObject<HTMLElement | null>,
  deps: unknown[] = []
) {
  const { compactMode } = useMimi();

  useEffect(() => {
    const scope = scopeRef.current ?? document;
    if (compactMode) {
      scope.querySelectorAll<HTMLElement>(".spatial-card").forEach((card) => {
        gsap.killTweensOf(card);
        delete card.dataset.tiltBound;
        card.style.transform = "";
        card.style.willChange = "";
        card.style.setProperty("--glare-opacity", "0");
      });
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (reduced || !fine) return;

    const cleanups: Array<() => void> = [];

    scope.querySelectorAll<HTMLElement>(".spatial-card").forEach((card) => {
      if (card.dataset.tiltBound === "1") return;
      card.dataset.tiltBound = "1";

      const maxTilt = card.classList.contains("composer")
        ? 1.2
        : card.classList.contains("welcome")
        ? 2.2
        : 1.8;

      const onEnter = () => {
        card.style.willChange = "transform";
      };

      const onMove = (e: MouseEvent) => {
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--mx", `${((nx + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${((ny + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty("--glare-opacity", "0.35");

        gsap.to(card, {
          rotateY: nx * maxTilt * 2,
          rotateX: -ny * maxTilt * 2,
          z: 4,
          transformPerspective: 1200,
          duration: 0.35,
          ease: "power2.out",
          overwrite: "auto",
        });
      };

      const onLeave = () => {
        card.style.setProperty("--glare-opacity", "0");
        gsap.to(card, {
          rotateX: 0,
          rotateY: 0,
          z: 0,
          duration: 0.5,
          ease: "power3.out",
          overwrite: "auto",
          onComplete: () => {
            card.style.willChange = "auto";
          },
        });
      };

      card.addEventListener("mouseenter", onEnter);
      card.addEventListener("mousemove", onMove);
      card.addEventListener("mouseleave", onLeave);

      cleanups.push(() => {
        delete card.dataset.tiltBound;
        card.removeEventListener("mouseenter", onEnter);
        card.removeEventListener("mousemove", onMove);
        card.removeEventListener("mouseleave", onLeave);
      });
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, compactMode]);
}

export function useFeedAnimations(
  containerRef: React.RefObject<HTMLElement | null>,
  itemKey: string
) {
  const { compactMode } = useMimi();
  useSpatialTilt(containerRef, [itemKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (compactMode) {
      container
        .querySelectorAll<HTMLElement>(".post, .profile-card, .empty, .post-image")
        .forEach((el) => {
          gsap.killTweensOf(el);
          el.style.opacity = "";
          el.style.transform = "";
          el.style.willChange = "";
        });
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const triggers: ScrollTrigger[] = [];

    const cards = Array.from(
      container.querySelectorAll<HTMLElement>(
        ".post:not([data-animated]), .profile-card:not([data-animated]), .empty:not([data-animated])"
      )
    );

    if (cards.length > 0) {
      cards.forEach((c) => {
        c.dataset.animated = "1";
      });
      gsap.set(cards, {
        opacity: 0,
        y: 16,
      });

      const batchTriggers = ScrollTrigger.batch(cards, {
        start: "top 94%",
        once: true,
        onEnter: (batch) => {
          batch.forEach((el) => {
            (el as HTMLElement).style.willChange = "transform, opacity";
          });
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            duration: 0.36,
            stagger: 0.05,
            ease: "power3.out",
            clearProps: "transform",
            onComplete: () => {
              batch.forEach((el) => {
                (el as HTMLElement).style.willChange = "auto";
              });
            },
          });
        },
      });

      if (Array.isArray(batchTriggers)) {
        triggers.push(...batchTriggers);
      }
    }

    container.querySelectorAll<HTMLElement>(".post-image").forEach((img) => {
      if (img.dataset.parallaxBound === "1") return;
      img.dataset.parallaxBound = "1";
      const tween = gsap.fromTo(
        img,
        { yPercent: -5, scale: 1.08 },
        {
          yPercent: 5,
          scale: 1.08,
          ease: "none",
          scrollTrigger: {
            trigger: img.closest(".post-media") || img,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        }
      );
      if (tween.scrollTrigger) {
        triggers.push(tween.scrollTrigger);
      }
    });

    ScrollTrigger.refresh();

    return () => {
      triggers.forEach((t) => t.kill());
    };
  }, [containerRef, itemKey, compactMode]);
}

export function SpatialBackground() {
  const bgRef = useRef<HTMLDivElement>(null);
  const { compactMode, bgPattern } = useMimi();

  useEffect(() => {
    if (compactMode || bgPattern !== "sparkles") return;
    const bg = bgRef.current;
    if (!bg) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (reduced) return;

    const starNodes = Array.from(bg.querySelectorAll<HTMLElement>(".bg-star"));
    const floatTweens = starNodes.map((star, idx) =>
      gsap.to(star, {
        y: idx % 2 === 0 ? -12 : 12,
        x: idx % 3 === 0 ? 7 : -7,
        rotation: idx % 2 === 0 ? 15 : -15,
        scale: 1.12,
        opacity: 0.85,
        duration: BG_STARS[idx]?.duration ?? 5,
        delay: BG_STARS[idx]?.delay ?? 0,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      })
    );

    const onPointerMove = (e: PointerEvent) => {
      if (document.querySelector(".modal-backdrop")) return;
      const dx = (e.clientX / window.innerWidth - 0.5) * 22;
      const dy = (e.clientY / window.innerHeight - 0.5) * 18;
      starNodes.forEach((el, idx) => {
        const depth = BG_STARS[idx]?.depth ?? 0.6;
        gsap.to(el, {
          marginLeft: dx * depth,
          marginTop: dy * depth,
          duration: 0.9,
          ease: "power2.out",
          overwrite: "auto",
        });
      });
    };

    if (fine) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    return () => {
      floatTweens.forEach((tw) => tw.kill());
      if (fine) {
        window.removeEventListener("pointermove", onPointerMove);
      }
    };
  }, [compactMode, bgPattern]);

  if (compactMode) return null;

  return (
    <>
      {bgPattern !== "none" && bgPattern !== "sparkles" && (
        <div
          className={`bg-pattern-layer pattern-${bgPattern}`}
          aria-hidden="true"
        />
      )}
      {bgPattern === "sparkles" && (
        <div className="spatial-bg" ref={bgRef} aria-hidden="true">
          {BG_STARS.map((star, idx) => (
            <span
              key={idx}
              className={`bg-star tint-${star.tint}`}
              style={{
                top: star.top,
                left: star.left,
                width: star.size,
                height: star.size,
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" width="100%" height="100%">
                <path
                  d="M12 2 14.2 9.8 22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z"
                  fill="currentColor"
                />
              </svg>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
