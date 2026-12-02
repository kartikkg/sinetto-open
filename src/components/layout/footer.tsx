import { APP_NAME } from "@/lib/brand";
import Link from "next/link";

/**
 * TMDB's terms of use require attribution and their logo wherever their data
 * is shown, plus a statement that they do not endorse the product.
 */
export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/10 px-4 py-10 sm:px-8 lg:px-12">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="text-lg font-extrabold uppercase tracking-tighter text-primary">
            {APP_NAME}
          </span>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Track what you watch, discover what&apos;s next, and never lose your place in a
            series.
          </p>
          <nav aria-label="Legal" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <Link href="/terms" className="can-hover:hover:text-white">Terms</Link>
            <Link href="/privacy" className="can-hover:hover:text-white">Privacy</Link>
            <Link href="/contact" className="can-hover:hover:text-white">Contact</Link>
          </nav>
        </div>

        <div className="flex items-start gap-3">
          {/* TMDB primary logo, inlined so it works offline */}
          <svg
            viewBox="0 0 190 81"
            className="mt-0.5 h-5 w-auto shrink-0"
            role="img"
            aria-label="The Movie Database"
          >
            <defs>
              <linearGradient id="tmdb-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#90cea1" />
                <stop offset="56%" stopColor="#3cbec9" />
                <stop offset="100%" stopColor="#00b3e5" />
              </linearGradient>
            </defs>
            <rect width="190" height="81" rx="12" fill="url(#tmdb-grad)" />
            <text
              x="95"
              y="54"
              textAnchor="middle"
              fill="#0d253f"
              fontSize="36"
              fontWeight="700"
              fontFamily="Arial, Helvetica, sans-serif"
            >
              TMDB
            </text>
          </svg>

          <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            This product uses the TMDB API but is not endorsed or certified by{" "}
            <Link
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white underline underline-offset-2"
            >
              TMDB
            </Link>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
