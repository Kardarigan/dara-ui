import React, { useEffect, useRef } from "react";
import {
  backgroundLayerStyle,
  backgroundCanvasStyle,
} from "../shared/backgroundLayer";
import { useBackgroundAudio } from "../shared/useBackgroundAudio";
import { createGlobeAudio } from "./globeAudio";
import { LAND, WATER } from "./globeData";
import type { Polygon } from "./globeData";

export interface GlobeProps {
  /**
   * Dot color (any CSS color or a CSS variable)
   * @default "var(--color-primary)"
   */
  color?: string;
  /**
   * Number of dots over the whole sphere, land dots are brighter
   * @default 2600
   */
  count?: number;
  /**
   * Globe diameter as a share of the shorter viewport side (0-1)
   * @default 0.7
   */
  size?: number;
  /**
   * Rotation speed in degrees per second
   * @default 8
   */
  speed?: number;
  /**
   * Axial tilt in degrees
   * @default 23.4
   */
  tilt?: number;
  /**
   * Static stars drawn behind the globe
   * @default true
   */
  stars?: boolean;
  /**
   * Opacity of the whole layer (0-1)
   * @default 0.5
   */
  opacity?: number;
  /**
   * Blur of the whole layer in pixels
   * @default 0
   */
  blur?: number;
  /**
   * Maximum frames per second
   * @default 24
   */
  fps?: number;
  /**
   * Synthesized deep space void with a slow drone, wind and distant pings
   * Starts after the first user interaction when the browser requires it
   * @default false
   */
  sound?: boolean;
  /**
   * Sound volume (0-1)
   * @default 0.5
   */
  volume?: number;
  /**
   * Additional className
   */
  className?: string;
}

interface Shape {
  points: Polygon;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface World {
  count: number;
  points: Float32Array;
  land: Uint8Array;
}

// ============================================
// CONSTANTS
// ============================================

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const MAX_RATIO = 1.5;
const START_LONGITUDE = 20;
const LIGHT_X = -0.453;
const LIGHT_Y = 0.423;
const LIGHT_Z = 0.785;
const STAR_COUNT = 90;

// ============================================
// HELPERS
// ============================================

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

// Resolve CSS custom properties to concrete color strings
const resolveToken = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("var(")) return trimmed;
  const [name, fallback] = trimmed.slice(4, -1).split(/,(.+)/);
  const resolved = getComputedStyle(document.documentElement)
    .getPropertyValue(name.trim())
    .trim();
  return resolved || (fallback ? resolveToken(fallback) : "#ffffff");
};

// Parses any CSS color through a 1x1 canvas
const parseColor = (
  probe: CanvasRenderingContext2D | null,
  value: string,
): number[] => {
  if (!probe) return [124, 92, 255];
  probe.fillStyle = "#7c5cff";
  probe.fillStyle = resolveToken(value);
  const out = probe.fillStyle as string;

  if (out.startsWith("#")) {
    return [
      parseInt(out.slice(1, 3), 16),
      parseInt(out.slice(3, 5), 16),
      parseInt(out.slice(5, 7), 16),
    ];
  }

  const parts = out.match(/[\d.]+/g);
  return parts ? parts.slice(0, 3).map(Number) : [124, 92, 255];
};

// ============================================
// WORLD
// ============================================

let shapes: { land: Shape[]; water: Shape[] } | null = null;

const prepare = (polygons: Polygon[]): Shape[] =>
  polygons.map((points) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    points.forEach(([x, y]) => {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    });

    return { points, minX, maxX, minY, maxY };
  });

const getShapes = () => {
  if (!shapes) shapes = { land: prepare(LAND), water: prepare(WATER) };
  return shapes;
};

const contains = (shape: Shape, lon: number, lat: number) => {
  if (
    lon < shape.minX ||
    lon > shape.maxX ||
    lat < shape.minY ||
    lat > shape.maxY
  ) {
    return false;
  }

  const { points } = shape;
  let inside = false;

  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];

    if (
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }

  return inside;
};

const buildWorld = (count: number): World => {
  const { land: landShapes, water: waterShapes } = getShapes();
  const points = new Float32Array(count * 3);
  const land = new Uint8Array(count);
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const ring = Math.sqrt(1 - y * y);
    const theta = golden * i;
    const x = Math.cos(theta) * ring;
    const z = Math.sin(theta) * ring;

    points[i * 3] = x;
    points[i * 3 + 1] = y;
    points[i * 3 + 2] = z;

    const lat = Math.asin(y) / DEG;
    const lon = Math.atan2(x, z) / DEG;

    land[i] =
      landShapes.some((shape) => contains(shape, lon, lat)) &&
      !waterShapes.some((shape) => contains(shape, lon, lat))
        ? 1
        : 0;
  }

  return { count, points, land };
};

/**
 * Dara UI Globe - Rotating dotted Earth background
 *
 * Features:
 * - Land outlines turned into dots once, no textures, images or WebGL
 * - Even dot spread over the sphere with brighter land and dim ocean
 * - Axial tilt, soft light from the upper left and a thin atmosphere glow
 * - Optional static star field on its own canvas that is only painted on resize
 * - Dot color follows the primary theme color and re-tints on theme change
 * - Frame rate cap, capped pixel ratio and only the globe area cleared each frame
 * - Optional synthesized deep space void sound, no audio files
 * - Pauses while the tab is hidden and respects reduced motion
 * - Sized by its own fixed box, so it can never stretch the page
 */
export const Globe: React.FC<GlobeProps> = React.memo(
  ({
    color = "var(--color-primary)",
    count = 2600,
    size = 0.7,
    speed = 8,
    tilt = 23.4,
    stars = true,
    opacity = 0.5,
    blur = 0,
    fps = 24,
    sound = false,
    volume = 0.5,
    className = "",
  }) => {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const skyRef = useRef<HTMLCanvasElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Keep latest config in a ref so the render loop never restarts
    const cfg = useRef({ color, count, size, speed, tilt, stars, fps });
    cfg.current = { color, count, size, speed, tilt, stars, fps };

    useBackgroundAudio(createGlobeAudio, sound, volume);

    useEffect(() => {
      const wrapper = wrapperRef.current;
      const canvas = canvasRef.current;
      const sky = skyRef.current;
      if (!wrapper || !canvas || !sky) return;

      const ctx = canvas.getContext("2d");
      const skyCtx = sky.getContext("2d");
      if (!ctx || !skyCtx) return;

      const probe = document.createElement("canvas");
      probe.width = 1;
      probe.height = 1;
      const probeCtx = probe.getContext("2d", { willReadFrequently: true });

      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      const view = { width: 1, height: 1, ratio: 1 };
      const state = { angle: -START_LONGITUDE * DEG };

      let world: World | null = null;
      let rgb = [124, 92, 255];
      let lastColor = "";
      let lastStars = true;

      // ============================================
      // THEME
      // ============================================
      const readTheme = () => {
        rgb = parseColor(probeCtx, cfg.current.color);
        lastColor = cfg.current.color;
      };
      readTheme();

      // ============================================
      // SKY
      // ============================================
      const paintSky = () => {
        skyCtx.clearRect(0, 0, view.width, view.height);
        lastStars = cfg.current.stars;
        if (!lastStars) return;

        const [r, g, b] = rgb;

        for (let i = 0; i < STAR_COUNT; i++) {
          const tinted = Math.random() < 0.3;
          const length = 0.6 + Math.random() * 1.1;

          skyCtx.globalAlpha = 0.15 + Math.random() * 0.55;
          skyCtx.fillStyle = tinted ? `rgb(${r},${g},${b})` : "#ffffff";
          skyCtx.fillRect(
            Math.random() * view.width,
            Math.random() * view.height,
            length,
            length,
          );
        }

        skyCtx.globalAlpha = 1;
      };

      // ============================================
      // DRAW
      // ============================================
      const draw = (dt: number) => {
        const c = cfg.current;

        if (c.color !== lastColor) {
          readTheme();
          paintSky();
        }
        if (c.stars !== lastStars) paintSky();
        if (!world || world.count !== c.count) world = buildWorld(c.count);

        if (!reduce) state.angle += c.speed * DEG * dt;

        const cx = view.width / 2;
        const cy = view.height / 2;
        const radius = Math.max(
          40,
          (Math.min(view.width, view.height) * c.size) / 2,
        );
        const reach = radius * 1.3;
        const unit = Math.max(0.8, radius / 320);
        const [r, g, b] = rgb;

        ctx.clearRect(cx - reach, cy - reach, reach * 2, reach * 2);

        // ----- Atmosphere -----
        const glow = ctx.createRadialGradient(
          cx,
          cy,
          radius * 0.92,
          cx,
          cy,
          reach,
        );
        glow.addColorStop(0, `rgba(${r},${g},${b},0.26)`);
        glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, reach, 0, TAU);
        ctx.fill();

        // ----- Body -----
        ctx.fillStyle = `rgba(${r},${g},${b},0.06)`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = `rgba(${r},${g},${b},0.32)`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // ----- Dots -----
        const cosA = Math.cos(state.angle);
        const sinA = Math.sin(state.angle);
        const tiltRad = c.tilt * DEG;
        const cosT = Math.cos(tiltRad);
        const sinT = Math.sin(tiltRad);
        const { points, land } = world;

        ctx.fillStyle = `rgb(${r},${g},${b})`;

        for (let i = 0; i < world.count; i++) {
          const x0 = points[i * 3];
          const y0 = points[i * 3 + 1];
          const z0 = points[i * 3 + 2];

          const x1 = x0 * cosA + z0 * sinA;
          const z1 = -x0 * sinA + z0 * cosA;
          const y2 = y0 * cosT - z1 * sinT;
          const z2 = y0 * sinT + z1 * cosT;

          if (z2 <= 0.03) continue;

          const lit = Math.max(0, x1 * LIGHT_X + y2 * LIGHT_Y + z2 * LIGHT_Z);
          const sx = cx + x1 * radius;
          const sy = cy - y2 * radius;

          if (land[i]) {
            const s = unit * (0.9 + 1.3 * z2);
            ctx.globalAlpha = clamp(
              (0.2 + 0.8 * lit) * Math.pow(z2, 0.4),
              0,
              1,
            );
            ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
          } else {
            const s = unit * (0.55 + 0.5 * z2);
            ctx.globalAlpha = 0.1 + 0.2 * lit;
            ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
          }
        }

        ctx.globalAlpha = 1;
      };

      const themeObserver = new MutationObserver(() => {
        readTheme();
        paintSky();
        if (reduce) draw(0);
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      // ============================================
      // LOOP
      // ============================================
      let raf = 0;
      let lastDraw = 0;

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);

        if (document.hidden) {
          lastDraw = 0;
          return;
        }

        const interval = 1000 / clamp(cfg.current.fps, 10, 60);
        if (lastDraw && now - lastDraw < interval - 2) return;

        const dt = lastDraw ? clamp((now - lastDraw) / 1000, 0, 0.1) : 1 / 30;
        lastDraw = now;

        draw(dt);
      };

      // ============================================
      // EVENTS
      // ============================================
      const resize = () => {
        const width = Math.max(1, wrapper.clientWidth);
        const height = Math.max(1, wrapper.clientHeight);
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);

        view.width = width;
        view.height = height;
        view.ratio = ratio;

        [canvas, sky].forEach((target) => {
          target.width = Math.round(width * ratio);
          target.height = Math.round(height * ratio);
        });
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        skyCtx.setTransform(ratio, 0, 0, ratio, 0, 0);

        paintSky();
        draw(0);
      };

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(wrapper);

      resize();
      if (!reduce) raf = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        themeObserver.disconnect();
      };
    }, []);

    return (
      <div
        ref={wrapperRef}
        aria-hidden="true"
        className={className}
        style={{
          ...backgroundLayerStyle,
          zIndex: 0,
          opacity: Math.min(1, Math.max(0, opacity)),
          filter: blur > 0 ? `blur(${blur}px)` : undefined,
        }}
      >
        <canvas ref={skyRef} style={backgroundCanvasStyle} />
        <canvas ref={canvasRef} style={backgroundCanvasStyle} />
      </div>
    );
  },
);

Globe.displayName = "Globe";
export default Globe;
