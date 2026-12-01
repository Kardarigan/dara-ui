import { useEffect } from "react";

export interface CursorImage {
  /**
   * Image URL (png, svg, cur) or inline SVG code - keep it at 32x32 or smaller
   */
  src: string;
  /**
   * Click point inside the image in pixels
   * @default [0, 0]
   */
  hotspot?: [number, number];
}

export interface CustomCursorProps {
  /**
   * Cursor used everywhere by default. Falls back to the built-in arrow
   * Accepts an image URL, inline SVG code or a CursorImage with a hotspot
   */
  defaultCursor?: string | CursorImage;
  /**
   * Cursor used over links, buttons and other clickable elements.
   * Falls back to the built-in ring
   * Accepts an image URL, inline SVG code or a CursorImage with a hotspot
   */
  pointerCursor?: string | CursorImage;
  /**
   * Cursor used over text fields. Falls back to the default cursor
   * Accepts an image URL, inline SVG code or a CursorImage with a hotspot
   */
  textCursor?: string | CursorImage;
  /**
   * Size of the built-in cursors in pixels, also the size given to SVG code without one
   * @default 32
   */
  size?: number;
  /**
   * Color of the built-in cursors (any CSS color or a CSS variable)
   * @default "var(--color-primary-solid)"
   */
  color?: string;
}

const MAX_SIZE = 64;

const readColor = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("var(")) return trimmed;
  const name = trimmed.slice(4, -1).split(",")[0].trim();
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    "#7c5cff"
  );
};

const arrowSvg = (size: number, fill: string, stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32"><path d="M5 3v21l5.5-5 4 8.5 3.5-1.6-4-8.2 7.5-.2z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

const ringSvg = (size: number, fill: string, stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10.5" fill="${fill}" fill-opacity="0.18" stroke="${fill}" stroke-width="2"/><circle cx="16" cy="16" r="3.4" fill="${fill}" stroke="${stroke}" stroke-width="1"/></svg>`;

const svgCursor = (svg: string, hotX: number, hotY: number, fallback: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotX} ${hotY}, ${fallback}`;

const isSvgCode = (value: string) => /^\s*<svg[\s>]/i.test(value);

const normalizeSvg = (svg: string, px: number) =>
  svg.trim().replace(/<svg([^>]*)>/i, (_match, attrs: string) => {
    let next = attrs;
    if (!/\sxmlns=/i.test(next)) next += ' xmlns="http://www.w3.org/2000/svg"';
    if (!/\swidth=/i.test(next)) next += ` width="${px}"`;
    if (!/\sheight=/i.test(next)) next += ` height="${px}"`;
    return `<svg${next}>`;
  });

const imageCursor = (
  image: string | CursorImage,
  fallback: string,
  px: number,
): string => {
  const { src, hotspot = [0, 0] } =
    typeof image === "string"
      ? { src: image, hotspot: [0, 0] as [number, number] }
      : image;
  const url = isSvgCode(src)
    ? `data:image/svg+xml,${encodeURIComponent(normalizeSvg(src, px))}`
    : src;
  return `url("${url}") ${hotspot[0]} ${hotspot[1]}, ${fallback}`;
};

/**
 * Dara UI CustomCursor - Themed cursors with default, pointer and text variants
 *
 * Features:
 * - Native CSS cursors, so there is no lag and no extra render loop
 * - Built-in arrow and ring cursors colored from the active theme
 * - Bring your own default, pointer and text cursors as image files or SVG code
 * - Custom hotspots through the CursorImage form
 * - Text cursor follows the default cursor when it is not given
 * - Pointer cursor applies to links, buttons, tabs, options and checkable inputs
 * - Disabled elements keep not-allowed
 * - Only active on devices with a fine pointer
 * - Renders nothing, mount it once near the app root
 */
export const CustomCursor: React.FC<CustomCursorProps> = ({
  defaultCursor,
  pointerCursor,
  textCursor,
  size = 32,
  color = "var(--color-primary-solid)",
}) => {
  const defaultKey = JSON.stringify(defaultCursor ?? null);
  const pointerKey = JSON.stringify(pointerCursor ?? null);
  const textKey = JSON.stringify(textCursor ?? null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const root = document.documentElement;
    const px = Math.min(MAX_SIZE, Math.max(12, size));

    const apply = () => {
      const fill = readColor(color);
      const stroke = readColor("var(--color-text-primary)");

      const defaultValue = defaultCursor
        ? imageCursor(defaultCursor, "auto", px)
        : svgCursor(arrowSvg(px, fill, stroke), 3, 2, "auto");

      root.style.setProperty("--dara-cursor", defaultValue);
      root.style.setProperty(
        "--dara-cursor-pointer",
        pointerCursor
          ? imageCursor(pointerCursor, "pointer", px)
          : svgCursor(
              ringSvg(px, fill, stroke),
              Math.round(px / 2),
              Math.round(px / 2),
              "pointer",
            ),
      );
      root.style.setProperty(
        "--dara-cursor-text",
        textCursor ? imageCursor(textCursor, "text", px) : defaultValue,
      );
      root.setAttribute("data-dara-cursor", "true");
    };

    apply();

    const observer = new MutationObserver(apply);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      observer.disconnect();
      root.removeAttribute("data-dara-cursor");
      root.style.removeProperty("--dara-cursor");
      root.style.removeProperty("--dara-cursor-pointer");
      root.style.removeProperty("--dara-cursor-text");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultKey, pointerKey, textKey, size, color]);

  return null;
};

CustomCursor.displayName = "CustomCursor";
export default CustomCursor;
