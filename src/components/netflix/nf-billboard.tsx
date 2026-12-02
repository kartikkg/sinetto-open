import Link from "next/link";
import Image from "next/image";
import { Info, Star, Film, Tv } from "lucide-react";
import { getBackdropUrl, getImageUrl } from "@/lib/tmdb-images";
import { BillboardActions } from "@/components/tracking/billboard-actions";
import { type CardItem, lengthLabel } from "@/lib/card-item";

export function NfBillboard({ item }: { item: CardItem }) {
  const href = item.mediaType === "movie" ? `/movies/${item.id}` : `/shows/${item.id}`;
  const Icon = item.mediaType === "movie" ? Film : Tv;

  return (
    <div className="billboard-h relative w-full">
      {/* The artwork fades out at the bottom into the page's ambient light. */}
      <div className="fade-out-bottom absolute inset-0">
      {item.backdropPath ? (
        <Image
          src={getBackdropUrl(item.backdropPath, "original")}
          alt={item.title}
          fill
          priority
          className="object-cover object-top"
          sizes="100vw"
        />
      ) : item.posterPath ? (
        // Poster blown up and blurred — better than an empty hero when TMDB
        // has no backdrop for this title.
        <Image
          src={getImageUrl(item.posterPath, "w780")}
          alt={item.title}
          fill
          priority
          className="scale-110 object-cover object-top blur-sm"
          sizes="100vw"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,_rgba(255,255,255,0.15),_transparent_55%)]" />
      )}

      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
      </div>

      <div className="relative flex h-full items-end">
        <div className="w-full max-w-2xl px-4 pb-[16vh] sm:px-8 lg:px-12">
          <p className="glass mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs font-medium uppercase tracking-wider text-white/90">
            <Icon className="h-3.5 w-3.5" />
            {item.mediaType === "movie" ? "Film" : "Series"}
          </p>

          <h2 className="billboard-text-shadow text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-7xl">
            {item.title}
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/90">
            {/* Unreleased titles have no votes yet: no rating rather than "0.0". */}
            {item.rating > 0 && (
              <span className="flex items-center gap-1.5 font-semibold">
                <Star className="h-4 w-4 fill-primary text-primary" />
                {item.rating.toFixed(1)}
              </span>
            )}
            <span>{item.year}</span>
            {/* Trending lists don't include season counts; without one this would repeat the year. */}
            {item.mediaType === "tv" && item.seasons ? <span>{lengthLabel(item)}</span> : null}
            {item.status && <span className="text-white/70">{item.status}</span>}
            {item.genres?.length ? (
              <span className="text-white/70">{item.genres.join(" · ")}</span>
            ) : null}
          </div>

          <p className="billboard-text-shadow mt-4 max-w-xl text-sm leading-relaxed text-white/90 sm:text-lg line-clamp-3">
            {item.overview}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <BillboardActions item={item} />
            <Link
              href={href}
              className="inline-flex min-h-[44px] flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-base font-semibold text-white backdrop-blur-xl transition-colors active:bg-white/25 can-hover:hover:bg-white/20 sm:flex-none sm:px-8 sm:py-3 sm:text-lg"
            >
              <Info className="h-5 w-5 sm:h-6 sm:w-6" />
              Details
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
