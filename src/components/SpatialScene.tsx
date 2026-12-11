"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function useSpatialTilt(scopeRef: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const scope = scopeRef.current ?? document;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (reduced || !fine) return;

    const cleanups: Array<() => void> = [];

    scope.querySelectorAll<HTMLElement>(".spatial-card").forEach((card) => {
      if (card.dataset.tiltBound === "1") return;
      card.dataset.tiltBound = "1";

      const maxTilt = card.classList.contains("composer")
        ? 2.5
        : card.classList.contains("welcome")
        ? 7.5
        : 6.5;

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
        card.style.setProperty("--glare-opacity", "1");

        gsap.to(card, {
          rotateY: nx * maxTilt * 2,
          rotateX: -ny * maxTilt * 2,
          z: 12,
          transformPerspective: 1100,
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
  }, deps);
}

export function useFeedAnimations(
  containerRef: React.RefObject<HTMLElement | null>,
  itemKey: string
) {
  useSpatialTilt(containerRef, [itemKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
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
        y: 44,
        rotateX: 15,
        rotateY: -5,
        z: -36,
        transformPerspective: 1050,
      });

      const batchTriggers = ScrollTrigger.batch(cards, {
        start: "top 92%",
        once: true,
        onEnter: (batch) => {
          batch.forEach((el) => {
            (el as HTMLElement).style.willChange = "transform";
          });
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            rotateX: 0,
            rotateY: 0,
            z: 0,
            duration: 0.7,
            stagger: 0.1,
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
  }, [containerRef, itemKey]);
}

export function SpatialBackground() {
  const bgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bg = bgRef.current;
    if (!bg) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (reduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const triggers: ScrollTrigger[] = [];

    bg.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
      const factor = parseFloat(el.dataset.parallax || "0.15");
      const tween = gsap.to(el, {
        y: () => window.innerHeight * factor,
        rotation: factor * 28,
        ease: "none",
        scrollTrigger: {
          trigger: document.body,
          start: "top top",
          end: "bottom bottom",
          scrub: 1.1,
        },
      });
      if (tween.scrollTrigger) triggers.push(tween.scrollTrigger);
    });

    const onPointerMove = (e: PointerEvent) => {
      if (document.querySelector(".modal-backdrop")) return;
      const charms = bg.querySelectorAll<HTMLElement>(".float-charm, .float-orb");
      const dx = (e.clientX / window.innerWidth - 0.5) * 26;
      const dy = (e.clientY / window.innerHeight - 0.5) * 26;
      charms.forEach((el, idx) => {
        const depth = ((idx % 3) + 1) * 0.45;
        gsap.to(el, {
          x: dx * depth,
          yPercent: dy * depth * 0.3,
          duration: 0.8,
          ease: "power2.out",
          overwrite: "auto",
        });
      });
    };

    if (fine) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    return () => {
      triggers.forEach((t) => t.kill());
      if (fine) {
        window.removeEventListener("pointermove", onPointerMove);
      }
    };
  }, []);

  return (
    <div className="spatial-bg" ref={bgRef} aria-hidden="true">
      <div className="iso-floor" data-parallax="0.08">
        <div className="iso-tile t1" />
        <div className="iso-tile t2" />
        <div className="iso-tile t3" />
      </div>
      <div className="float-orb o1" data-parallax="-0.18" />
      <div className="float-orb o2" data-parallax="0.22" />
      <div className="float-orb o3" data-parallax="-0.14" />
      <div className="float-charm c1" data-parallax="-0.28">
        ✿
      </div>
      <div className="float-charm c2" data-parallax="0.25">
        ☁
      </div>
      <div className="float-charm c3" data-parallax="-0.22">
        ✦
      </div>
    </div>
  );
}
