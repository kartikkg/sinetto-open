import Image from "next/image";
import { getBackdropUrl, getImageUrl } from "@/lib/tmdb-images";
import { cn } from "@/lib/utils";

/**
 * Ambient light: a title's own artwork, tiny and heavily blurred, glowing
 * behind the page so the page takes on its colours (like a TV's ambient
 * mode). The blur is drawn on a small layer that's then scaled up, which is
 * cheap even on phones, and the blur hides the low resolution, so the
 * smallest TMDB images do.
 */

/** A small copy of a title's artwork for ambient light: a 300px backdrop, else a 185px poster. */
export function ambientArt(backdropPath?: string | null, posterPath?: string | null): string | null {
  if (backdropPath) return getBackdropUrl(backdropPath, "w300");
  if (posterPath) return getImageUrl(posterPath, "w185");
  return null;
}

/** The glow itself, sized by its container (the ambient stage). */
export function AmbientGlow({ src, className }: { src: string; className?: string }) {
  return (
    <div className={cn("ambient-glow", className)}>
      <Image src={src} alt="" fill unoptimized sizes="300px" className="object-cover" />
    </div>
  );
}

/**
 * A poster with a halo of its own colours: a blurred copy sits just below
 * it, a little larger, so the poster seems to float in its own light.
 */
export function PosterGlow({ posterPath, className, children }: { posterPath: string | null; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("relative isolate", className)}>
      {posterPath && (
        <div aria-hidden className="poster-glow pointer-events-none absolute inset-0 -z-10">
          <Image src={getImageUrl(posterPath, "w185")} alt="" fill unoptimized sizes="185px" className="object-cover" />
        </div>
      )}
      {children}
    </div>
  );
}
