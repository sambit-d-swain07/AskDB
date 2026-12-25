"use client";

import { useEffect, useRef } from "react";

const DEFAULT_BLOBS = [
  // Deep violet / electric indigo palette matched to the Ruixen Moon chat glow
  { color: "rgba(109, 91, 247, 0.34)", fx: 1, fy: 2, px: 0.0, py: 0.8, radius: 0.58 },
  { color: "rgba(76, 63, 212, 0.30)", fx: 2, fy: 1, px: 1.5, py: 0.2, radius: 0.54 },
  { color: "rgba(139, 124, 248, 0.24)", fx: 1, fy: 3, px: 3.1, py: 2.0, radius: 0.5 },
  { color: "rgba(46, 37, 133, 0.32)", fx: 2, fy: 2, px: 4.4, py: 1.1, radius: 0.48 },
];

/**
 * Pure Canvas2D ambient Lissajous mesh gradient background.
 * No WebGL, no Remotion/Zod dependency, respects prefers-reduced-motion.
 */
export function GradientMesh({
  background = "#050505",
  loopSeconds = 18,
  className = "",
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let width = 0;
    let height = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(t) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);

      const angle = ((t / (loopSeconds * 1000)) * Math.PI * 2) % (Math.PI * 2);
      const baseDim = Math.max(width, height);

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const blob of DEFAULT_BLOBS) {
        const cx = width * (0.5 + 0.32 * Math.sin(angle * blob.fx + blob.px));
        const cy = height * (0.5 + 0.3 * Math.cos(angle * blob.fy + blob.py));
        const r = baseDim * blob.radius;

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, blob.color);
        grad.addColorStop(0.55, blob.color.replace(/[\d.]+\)$/, "0.08)"));
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    resize();
    if (prefersReduced) {
      drawFrame(loopSeconds * 250);
    } else {
      const start = performance.now();
      const tick = (now) => {
        drawFrame(now - start);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [background, loopSeconds]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
