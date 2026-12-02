import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * What images drawn on the server (link previews, the Wrapped share card)
 * need: posters, fetched with a time limit (see posterData), and Inter,
 * matching the app. The renderer's built-in font has no bold, so
 * headings came out regular without it. Loaded once; if the files can't be
 * read, images fall back to the built-in font rather than failing.
 */

export type OgFont = { name: string; data: Buffer; weight: 400 | 700 | 900; style: "normal" };

let fonts: Promise<OgFont[]> | null = null;

export function loadInter(): Promise<OgFont[]> {
  const dir = path.join(process.cwd(), "node_modules", "@fontsource", "inter", "files");
  fonts ??= Promise.all(
    ([400, 700, 900] as const).map(async (weight) => ({ name: "Inter", data: await readFile(path.join(dir, `inter-latin-${weight}-normal.woff`)), weight, style: "normal" as const }))
  ).catch((err) => {
    console.error("Image fonts failed to load", err);
    fonts = null;
    return [];
  });
  return fonts;
}

/**
 * A TMDB poster as a data URL for the image renderer, or null. Fetched here
 * with a time limit: handed a URL, the renderer fetches it with none, and a
 * stalled image CDN would hang the whole image.
 */
export async function posterData(posterPath: string | null | undefined, size = "w342"): Promise<string | null> {
  if (!posterPath) return null;
  try {
    const res = await fetch(`https://image.tmdb.org/t/p/${size}${posterPath}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

/** ImageResponse options for the fonts, or none to use the built-in one. */
export async function interOptions(): Promise<{ fonts?: OgFont[] }> {
  const loaded = await loadInter();
  return loaded.length ? { fonts: loaded } : {};
}
