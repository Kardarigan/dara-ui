import React, { useEffect, useRef } from "react";
import {
  backgroundLayerStyle,
  backgroundCanvasStyle,
} from "../shared/backgroundLayer";
import { useBackgroundAudio } from "../shared/useBackgroundAudio";
import { createTetrisAudio } from "./tetrisAudio";

export interface TetrisProps {
  /**
   * Number of falling pieces
   * @default 18
   */
  count?: number;
  /**
   * Piece colors - one color string or an array of colors
   * Replaces the theme colors when provided
   * @default theme tokens (primary, secondary, accent, success, warning)
   */
  colors?: string | string[];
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
   * Size of one block in pixels
   * @default 28
   */
  size?: number;
  /**
   * Fall speed range [min, max] in pixels per second
   * @default [40, 110]
   */
  speedRange?: [number, number];
  /**
   * Pieces rotate and slide sideways while falling
   * @default true
   */
  rotate?: boolean;
  /**
   * Pieces are pushed away by the mouse pointer
   * @default true
   */
  interactive?: boolean;
  /**
   * Pointer influence radius in pixels
   * @default 160
   */
  interactionRadius?: number;
  /**
   * Pointer push strength multiplier
   * @default 1
   */
  interactionStrength?: number;
  /**
   * Synthesized retro chiptune that loops while the layer is mounted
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

interface Piece {
  cells: number[][];
  x: number;
  targetX: number;
  y: number;
  speed: number;
  color: number;
  alpha: number;
  timer: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
}

// ============================================
// CONSTANTS
// ============================================

const DEFAULT_COLORS = [
  "var(--color-primary)",
  "var(--color-secondary)",
  "var(--color-accent)",
  "var(--color-success)",
  "var(--color-warning)",
];
const DEFAULT_SPEED: [number, number] = [40, 110];
const MAX_RATIO = 1.5;

const SHAPES: number[][][] = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
];

// ============================================
// HELPERS
// ============================================

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalizeColors = (colors?: string | string[]): string[] => {
  const list = (Array.isArray(colors) ? colors : colors ? [colors] : []).filter(
    Boolean,
  );
  return list.length > 0 ? list : DEFAULT_COLORS;
};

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

const extent = (cells: number[][]) => ({
  w: Math.max(...cells.map((cell) => cell[0])) + 1,
  h: Math.max(...cells.map((cell) => cell[1])) + 1,
});

const rotateCells = (cells: number[][]) => {
  const turned = cells.map(([x, y]) => [-y, x]);
  const minX = Math.min(...turned.map((cell) => cell[0]));
  const minY = Math.min(...turned.map((cell) => cell[1]));
  return turned.map(([x, y]) => [x - minX, y - minY]);
};

/**
 * Dara UI Tetris - Falling tetromino background
 *
 * Features:
 * - Seven classic tetromino shapes drawn as glass-like blocks
 * - Pieces fall at different speeds and recycle at the top
 * - Optional block-by-block sideways slides and quarter turns
 * - Theme-aware default colors that follow the active theme tokens
 * - One color or many, passed as a string or an array
 * - Layer opacity and blur control
 * - Optional synthesized chiptune melody, no audio files
 * - Optional mouse interaction that pushes pieces away from the pointer
 * - Pauses while the tab is hidden and respects reduced motion
 * - Sized by its own fixed box, so it can never stretch the page
 */
export const Tetris: React.FC<TetrisProps> = React.memo(
  ({
    count = 18,
    colors,
    opacity = 0.5,
    blur = 0,
    size = 28,
    speedRange = DEFAULT_SPEED,
    rotate = true,
    interactive = true,
    interactionRadius = 160,
    interactionStrength = 1,
    sound = false,
    volume = 0.5,
    className = "",
  }) => {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const colorList = normalizeColors(colors);
    const colorKey = colorList.join("|");

    // Keep latest config in a ref so the render loop never restarts
    const cfg = useRef({
      colorList,
      speedRange,
      rotate,
      interactive,
      interactionRadius,
      interactionStrength,
    });
    cfg.current = {
      colorList,
      speedRange,
      rotate,
      interactive,
      interactionRadius,
      interactionStrength,
    };

    useBackgroundAudio(createTetrisAudio, sound, volume);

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
      const pointer = { x: -9999, y: -9999, active: false };

      let palette: string[] = [];
      let pieces: Piece[] = [];

      // ============================================
      // THEME
      // ============================================
      const refreshPalette = () => {
        palette = cfg.current.colorList.map(resolveToken);
      };
      refreshPalette();

      const themeObserver = new MutationObserver(refreshPalette);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      // ============================================
      // PIECES
      // ============================================
      const createPiece = (scatter: boolean): Piece => {
        const cells = SHAPES[Math.floor(Math.random() * SHAPES.length)];
        const { w, h } = extent(cells);
        const columns = Math.max(1, Math.floor(view.width / size));
        const column = Math.floor(Math.random() * Math.max(1, columns - w + 1));
        const x = column * size;
        const y = scatter
          ? Math.random() * (view.height + h * size) - h * size
          : -h * size - Math.random() * size * 4;
        const [min, max] = cfg.current.speedRange;

        return {
          cells,
          x,
          targetX: x,
          y,
          speed: rand(min, max),
          color: Math.floor(Math.random() * palette.length),
          alpha: rand(0.45, 1),
          timer: rand(0.6, 2.4),
          dx: 0,
          dy: 0,
          vx: 0,
          vy: 0,
        };
      };

      const seed = () => {
        pieces = Array.from({ length: count }, () => createPiece(true));
      };

      const maneuver = (piece: Piece) => {
        const columns = Math.max(1, Math.floor(view.width / size));
        let cells = piece.cells;

        if (cfg.current.rotate && Math.random() < 0.45) {
          cells = rotateCells(cells);
        }

        const { w } = extent(cells);
        const shift =
          cells === piece.cells ? (Math.random() < 0.5 ? -1 : 1) : 0;
        const column = clamp(
          Math.round(piece.targetX / size) + shift,
          0,
          Math.max(0, columns - w),
        );

        piece.cells = cells;
        piece.targetX = column * size;
      };

      // ============================================
      // DRAW
      // ============================================
      const outline = (
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
      ) => {
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
        else ctx.rect(x, y, w, h);
      };

      const draw = (dt: number) => {
        const { width, height } = view;
        ctx.clearRect(0, 0, width, height);

        const { interactive, interactionRadius, interactionStrength } =
          cfg.current;
        const usePointer = interactive && pointer.active && !reduce;
        const radius = interactionRadius;
        const radiusSq = radius * radius;
        const k = dt * 60;
        const decay = Math.pow(0.9, k);
        const settle = Math.pow(0.97, k);

        const gap = Math.max(1, size * 0.07);
        const inner = size - gap * 2;
        const corner = Math.max(2, size * 0.18);

        ctx.lineWidth = Math.max(1, size * 0.05);
        ctx.lineJoin = "round";

        pieces.forEach((piece, index) => {
          const { w, h } = extent(piece.cells);

          if (!reduce) {
            piece.y += piece.speed * dt;
            piece.x += (piece.targetX - piece.x) * (1 - Math.exp(-dt * 12));
            piece.timer -= dt;

            if (piece.timer <= 0) {
              maneuver(piece);
              piece.timer = rand(0.8, 2.6);
            }
          }

          if (piece.y > height + 4) {
            pieces[index] = createPiece(false);
            return;
          }

          if (usePointer) {
            const diffX = piece.x + piece.dx + (w * size) / 2 - pointer.x;
            const diffY = piece.y + piece.dy + (h * size) / 2 - pointer.y;
            const distSq = diffX * diffX + diffY * diffY;

            if (distSq < radiusSq && distSq > 0.01) {
              const dist = Math.sqrt(distSq);
              const falloff = 1 - dist / radius;
              const force = falloff * falloff * 2.2 * interactionStrength * k;
              piece.vx += (diffX / dist) * force;
              piece.vy += (diffY / dist) * force;
            }
          }

          piece.vx *= decay;
          piece.vy *= decay;
          piece.dx = (piece.dx + piece.vx) * settle;
          piece.dy = (piece.dy + piece.vy) * settle;

          const color = palette[piece.color % palette.length] || "#ffffff";
          ctx.fillStyle = color;
          ctx.strokeStyle = color;

          piece.cells.forEach(([cx, cy]) => {
            const px = piece.x + piece.dx + cx * size + gap;
            const py = piece.y + piece.dy + cy * size + gap;

            if (py > height || py + inner < 0 || px > width || px + inner < 0) {
              return;
            }

            outline(px, py, inner, inner, corner);
            ctx.globalAlpha = piece.alpha * 0.3;
            ctx.fill();
            ctx.globalAlpha = piece.alpha * 0.9;
            ctx.stroke();
          });
        });

        ctx.globalAlpha = 1;
      };

      // ============================================
      // LOOP
      // ============================================
      let raf = 0;
      let lastTime = 0;

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);

        if (document.hidden) {
          lastTime = 0;
          return;
        }

        const dt = lastTime
          ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
          : 1 / 60;
        lastTime = now;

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

        if (widthChanged || pieces.length === 0) seed();
        if (reduce) draw(0);
      };

      const onPointerMove = (e: PointerEvent) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      };
      const onPointerLeave = () => {
        pointer.active = false;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (e.pointerType === "touch") pointer.active = false;
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(wrapper);

      resize();
      if (!reduce) raf = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        themeObserver.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        document.documentElement.removeEventListener(
          "pointerleave",
          onPointerLeave,
        );
      };
    }, [count, size, colorKey]);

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

Tetris.displayName = "Tetris";
export default Tetris;
