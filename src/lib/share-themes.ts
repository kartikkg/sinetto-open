/**
 * Looks for the Wrapped share card.
 * Shared by the card renderer (/api/wrapped/card) and the picker in the
 * stories, so the preview and the image always match.
 */

export interface ShareTheme {
  key: string;
  name: string;
  /** A CSS background-image (the renderer supports linear gradients). */
  background: string;
  text: string;
  muted: string;
  /** Highlights: the big number, the #1 marker. */
  accent: string;
  /** A plain colour for the picker's swatch border and small surfaces. */
  surface: string;
}

export const SHARE_THEMES: ShareTheme[] = [
  {
    key: "classic",
    name: "Classic",
    background: "linear-gradient(135deg, #fbbf24 0%, #f97316 50%, #e11d48 100%)",
    text: "#000000",
    muted: "rgba(0, 0, 0, 0.62)",
    accent: "#000000",
    surface: "rgba(0, 0, 0, 0.12)",
  },
  {
    key: "midnight",
    name: "Midnight",
    background: "linear-gradient(160deg, #0b1026 0%, #1e1b4b 55%, #3730a3 100%)",
    text: "#ffffff",
    muted: "rgba(255, 255, 255, 0.66)",
    accent: "#fbbf24",
    surface: "rgba(255, 255, 255, 0.1)",
  },
  {
    key: "noir",
    name: "Noir",
    background: "linear-gradient(180deg, #0a0a0a 0%, #1f1f1f 100%)",
    text: "#f5f5f4",
    muted: "rgba(245, 245, 244, 0.6)",
    accent: "#faa819",
    surface: "rgba(255, 255, 255, 0.08)",
  },
  {
    key: "matinee",
    name: "Matinee",
    background: "linear-gradient(160deg, #fdf6e3 0%, #f1dfb8 100%)",
    text: "#3b1f0e",
    muted: "rgba(59, 31, 14, 0.62)",
    accent: "#b91c1c",
    surface: "rgba(59, 31, 14, 0.08)",
  },
  {
    key: "neon",
    name: "Neon",
    background: "linear-gradient(135deg, #6d28d9 0%, #db2777 50%, #0891b2 100%)",
    text: "#ffffff",
    muted: "rgba(255, 255, 255, 0.78)",
    accent: "#fef08a",
    surface: "rgba(255, 255, 255, 0.14)",
  },
  {
    key: "evergreen",
    name: "Evergreen",
    background: "linear-gradient(160deg, #052e25 0%, #065f46 55%, #0f766e 100%)",
    text: "#ecfdf5",
    muted: "rgba(236, 253, 245, 0.7)",
    accent: "#fcd34d",
    surface: "rgba(255, 255, 255, 0.1)",
  },
];

export const DEFAULT_SHARE_THEME = SHARE_THEMES[0];

export function shareTheme(key: string | null | undefined): ShareTheme | undefined {
  return SHARE_THEMES.find((t) => t.key === key);
}
