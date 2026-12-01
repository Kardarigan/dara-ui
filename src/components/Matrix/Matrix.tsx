import React, { useEffect, useRef } from "react";
import {
  backgroundLayerStyle,
  backgroundCanvasStyle,
} from "../shared/backgroundLayer";
import { useBackgroundAudio } from "../shared/useBackgroundAudio";
import { createMatrixAudio } from "./matrixAudio";

export interface MatrixProps {
  /**
   * Glyph color (any CSS color or a CSS variable)
   * @default "var(--color-primary)"
   */
  color?: string;
  /**
   * Background color painted under the rain (any CSS color or a CSS variable)
   * @default "#03060c"
   */
  background?: string;
  /**
   * Share of columns that rain at the same time (0-1)
   * @default 0.6
   */
  density?: number;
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
   * Glyph size in pixels, also the column width
   * @default 16
   */
  size?: number;
  /**
   * Fall speed range [min, max] in rows per second
   * @default [9, 24]
   */
  speedRange?: [number, number];
  /**
   * Synthesized digital hum and data chirps, density follows the stream share and closeness follows opacity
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

interface Stream {
  col: number;
  head: number;
  speed: number;
  length: number;
  glyphs: string[];
}

// ============================================
// CONSTANTS
// ============================================

const GLYPH_SET = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789";
const GLYPH_POOL = 48;
const DEFAULT_SPEED: [number, number] = [9, 24];
const HEAD_COLOR = "#ffffff";
const MAX_RATIO = 1.5;
const FPS = 30;

// ============================================
// HELPERS
// ============================================

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const randomGlyph = () =>
  GLYPH_SET.charAt(Math.floor(Math.random() * GLYPH_SET.length));

// Resolve CSS custom properties to concrete color strings
const resolveToken = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("var(")) return trimmed;
  const [name, fallback] = trimmed.slice(4, -1).split(/,(.+)/);
  const resolved = getComputedStyle(document.documentElement)
    .getPropertyValue(name.trim())
    .trim();
  return resolved || (fallback ? resolveToken(fallback) : "#7c5cff");
};

/**
 * Dara UI Matrix - Classic digital rain background
 *
 * Features:
 * - Falling streams of katakana and digits with a bright white head
 * - Trails fade out smoothly behind every stream
 * - Glyph color follows the primary theme color and re-tints on theme change
 * - Dark background painted under the rain
 * - Density, layer opacity and blur control
 * - Glyphs keep flickering while they fall
 * - Optional synthesized digital hum and data chirps, no audio files
 * - Pauses while the tab is hidden and respects reduced motion
 * - Sized by its own fixed box, so it can never stretch the page
 */
export const Matrix: React.FC<MatrixProps> = React.memo(
  ({
    color = "var(--color-primary)",
    background = "#03060c",
    density = 0.6,
    opacity = 0.5,
    blur = 0,
    size = 16,
    speedRange = DEFAULT_SPEED,
    sound = false,
    volume = 0.5,
    className = "",
  }) => {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Keep latest config in a ref so the render loop never restarts
    const cfg = useRef({ color, background, density, speedRange });
    cfg.current = { color, background, density, speedRange };

    const audioRef = useBackgroundAudio(createMatrixAudio, sound, volume);

    useEffect(() => {
      audioRef.current?.setIntensity(density);
    }, [audioRef, density, sound]);

    useEffect(() => {
      audioRef.current?.setPresence(opacity);
    }, [audioRef, opacity, sound]);

    useEffect(() => {
      const wrapper = wrapperRef.current;
      const canvas = canvasRef.current;
      if (!wrapper || !canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      const view = { width: 1, height: 1, ratio: 1 };
      const palette = { glyph: "#7c5cff", ground: "#03060c" };

      let streams: Stream[] = [];
      let lastColor = "";
      let lastBackground = "";

      // ============================================
      // THEME
      // ============================================
      const refreshPalette = () => {
        const c = cfg.current;
        palette.glyph = resolveToken(c.color);
        palette.ground = resolveToken(c.background);
        lastColor = c.color;
        lastBackground = c.background;
      };
      refreshPalette();

      // ============================================
      // STREAMS
      // ============================================
      const columnCount = () => Math.max(1, Math.floor(view.width / size));
      const rowCount = () => Math.ceil(view.height / size) + 1;

      const createStream = (scatter: boolean): Stream => {
        const length = Math.round(rand(10, 26));
        const [min, max] = cfg.current.speedRange;

        return {
          col: Math.floor(Math.random() * columnCount()),
          head: scatter ? rand(-length, rowCount()) : -rand(0, 10),
          speed: rand(min, max),
          length,
          glyphs: Array.from({ length: GLYPH_POOL }, randomGlyph),
        };
      };

      const recycle = (stream: Stream) => {
        const [min, max] = cfg.current.speedRange;
        stream.col = Math.floor(Math.random() * columnCount());
        stream.length = Math.round(rand(10, 26));
        stream.head = -rand(0, 10);
        stream.speed = rand(min, max);
      };

      // ============================================
      // DRAW
      // ============================================
      const draw = (dt: number) => {
        const c = cfg.current;
        if (c.color !== lastColor || c.background !== lastBackground) {
          refreshPalette();
        }

        const { width, height } = view;
        const rows = rowCount();

        ctx.globalAlpha = 1;
        ctx.fillStyle = palette.ground;
        ctx.fillRect(0, 0, width, height);

        ctx.font = `${size}px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";

        const target =
          c.density > 0
            ? Math.max(1, Math.round(columnCount() * clamp(c.density, 0, 1)))
            : 0;
        while (streams.length < target) streams.push(createStream(true));
        if (streams.length > target) streams.length = target;

        streams.forEach((stream) => {
          if (!reduce) {
            stream.head += stream.speed * dt;

            if (Math.random() < dt * 10) {
              stream.glyphs[Math.floor(Math.random() * GLYPH_POOL)] =
                randomGlyph();
            }

            if (stream.head - stream.length > rows) recycle(stream);
          }

          const head = Math.floor(stream.head);
          const x = stream.col * size + size / 2;

          ctx.fillStyle = palette.glyph;

          for (let i = 1; i < stream.length; i++) {
            const row = head - i;
            if (row < 0 || row >= rows) continue;

            ctx.globalAlpha = Math.pow(1 - i / stream.length, 1.6) * 0.85;
            ctx.fillText(stream.glyphs[row % GLYPH_POOL], x, row * size);
          }

          if (head >= 0 && head < rows) {
            ctx.fillStyle = HEAD_COLOR;
            ctx.globalAlpha = 1;
            ctx.shadowColor = palette.glyph;
            ctx.shadowBlur = size * 0.9;
            ctx.fillText(stream.glyphs[head % GLYPH_POOL], x, head * size);
            ctx.shadowBlur = 0;
          }
        });

        ctx.globalAlpha = 1;
      };

      const themeObserver = new MutationObserver(() => {
        refreshPalette();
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

        const interval = 1000 / FPS;
        if (lastDraw && now - lastDraw < interval - 2) return;

        const dt = lastDraw ? clamp((now - lastDraw) / 1000, 0, 0.1) : 1 / FPS;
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
        const widthChanged = width !== view.width;

        view.width = width;
        view.height = height;
        view.ratio = ratio;

        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        if (widthChanged) streams = [];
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
    }, [size]);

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
        <canvas ref={canvasRef} style={backgroundCanvasStyle} />
      </div>
    );
  },
);

Matrix.displayName = "Matrix";
export default Matrix;
