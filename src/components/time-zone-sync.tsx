"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_TIME_ZONE, safeTimeZone, TZ_COOKIE } from "@/lib/time-zone";

function readCookie(name: string) {
  return document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/**
 * Tells the server the viewer's time zone, so dates it renders (history,
 * statistics, Wrapped) are in local time. When the zone is new — a first
 * visit, or travel — the current page is re-rendered once with it.
 */
export function TimeZoneSync() {
  const router = useRouter();

  useEffect(() => {
    let zone: string;
    try {
      zone = safeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      return;
    }

    const stored = readCookie(TZ_COOKIE);
    const previous = safeTimeZone(stored ? decodeURIComponent(stored) : undefined);
    if (stored && previous === zone) return;

    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    // Only refresh if the cookie was accepted and the server's guess was wrong;
    // with cookies blocked this would otherwise refresh on every visit.
    if (readCookie(TZ_COOKIE) && zone !== (stored ? previous : DEFAULT_TIME_ZONE)) router.refresh();
  }, [router]);

  return null;
}
