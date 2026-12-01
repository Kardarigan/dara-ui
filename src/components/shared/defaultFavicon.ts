import logoUrl from "../../assets/brand/logo.svg?inline";

// ============================================
// DEFAULT FAVICON
// ============================================

const OWN_ATTR = "data-dara-favicon";
const OTHER_ICON = `link[rel~="icon"]:not([${OWN_ATTR}])`;
const OWN_ICON = `link[${OWN_ATTR}]`;

let observer: MutationObserver | null = null;

const sync = () => {
  const head = document.head;
  if (!head) return;

  const own = head.querySelector(OWN_ICON);
  const other = head.querySelector(OTHER_ICON);

  if (other) {
    own?.remove();
    return;
  }

  if (own) return;

  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/svg+xml";
  link.href = logoUrl;
  link.setAttribute(OWN_ATTR, "");
  head.appendChild(link);
};

const start = () => {
  sync();
  if (observer || !document.head) return;

  observer = new MutationObserver(sync);
  observer.observe(document.head, { childList: true });
};

/**
 * Adds the Dara UI logo as the page favicon when no favicon exists
 *
 * Features:
 * - Does nothing when the page already declares its own icon
 * - Steps aside if the app adds its own icon later
 * - Uses an inlined SVG, so no file has to be copied into the app
 * - Safe on the server
 */
export function applyDefaultFavicon() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
    return;
  }

  start();
}
