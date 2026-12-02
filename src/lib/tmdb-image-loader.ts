/**
 * next/image loader for TMDB artwork.
 *
 * The default loader routes every image through the app server
 * (/_next/image), which downloads the original and re-encodes it with sharp —
 * the most expensive thing a page load asked of the server. TMDB's CDN
 * already serves each image pre-scaled, so this picks the smallest TMDB size
 * that covers the requested width and the browser fetches it from there.
 *
 * The size in the src (w342, original, …) is ignored: the width comes from
 * the Image's `sizes`, the same as with the default loader.
 */

const TMDB_IMAGE = /^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9_]+(\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp|svg))$/;

// Every one of these is served for posters, backdrops, stills and profiles.
// Wider than w1920 means `original`, often several MB, so it stops here.
const TMDB_WIDTHS = [92, 154, 185, 300, 342, 500, 780, 1280, 1920];

export default function tmdbImageLoader({ src, width }: { src: string; width: number }): string {
  const match = TMDB_IMAGE.exec(src);
  // Local placeholders and anything else are served as they are.
  if (!match) return src;

  const size = TMDB_WIDTHS.find((w) => w >= width) ?? TMDB_WIDTHS[TMDB_WIDTHS.length - 1];
  return `https://image.tmdb.org/t/p/w${size}${match[1]}`;
}
