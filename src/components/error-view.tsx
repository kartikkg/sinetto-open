"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCw } from "lucide-react";

/**
 * Shown when a page throws something unexpected. TMDB outages have their own
 * friendlier states; this is for everything else. `digest` is the id Next logs
 * on the server for this error, so a user can quote it.
 */
export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-16 text-center">
      <AlertTriangle className="h-10 w-10 text-primary" />
      <h1 className="mt-4 text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        This page hit an unexpected problem. Your lists and history are safe — try again, or head back home.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          onClick={reset}
          className="inline-flex min-h-[44px] items-center gap-2 rounded bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <RotateCw className="h-4 w-4" /> Try again
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded border border-white/20 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
        >
          <Home className="h-4 w-4" /> Home
        </Link>
      </div>
      {error.digest && <p className="mt-6 text-xs text-muted-foreground">Error reference: {error.digest}</p>}
    </div>
  );
}
