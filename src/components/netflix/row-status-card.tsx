"use client";

import Link from "next/link";
import { ArrowRight, Loader2, RotateCw } from "lucide-react";

const CARD =
  "backdrop-aspect flex w-[70vw] max-w-[320px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded border border-white/10 bg-white/[0.03] text-sm sm:w-[44vw] md:w-[30vw] lg:w-[18vw]";

type Status =
  | { kind: "loading"; label: string }
  | { kind: "retry"; onRetry: () => void }
  | { kind: "link"; href: string; label: string };

/** The card at the end of a row that loads as it's swiped: loading, failed, or finished. */
export function RowStatusCard(status: Status) {
  if (status.kind === "loading") {
    return (
      <div className={CARD} aria-live="polite">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="sr-only">{status.label}</span>
      </div>
    );
  }

  if (status.kind === "retry") {
    return (
      <button onClick={status.onRetry} className={CARD}>
        <RotateCw className="h-5 w-5 text-muted-foreground" />
        <span className="text-muted-foreground">Couldn&apos;t load more</span>
        <span className="font-semibold text-white">Retry</span>
      </button>
    );
  }

  return (
    <Link href={status.href} className={CARD}>
      <ArrowRight className="h-5 w-5 text-primary" />
      <span className="font-semibold text-white">{status.label}</span>
    </Link>
  );
}
