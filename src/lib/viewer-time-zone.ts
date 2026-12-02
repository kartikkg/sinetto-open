import { cache } from "react";
import { cookies } from "next/headers";
import { safeTimeZone, TZ_COOKIE } from "@/lib/time-zone";

/**
 * The time zone of whoever is viewing this request, from the cookie the
 * browser sets; UTC until it has. Reading cookies makes a route dynamic, so
 * call this only from pages that are per-user anyway.
 */
export const getViewerTimeZone = cache(async (): Promise<string> => {
  const jar = await cookies();
  return safeTimeZone(jar.get(TZ_COOKIE)?.value);
});
