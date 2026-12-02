import { unstable_cache } from "next/cache";
import { TMDBProvider } from "./tmdb-provider";
import type { EntertainmentProvider } from "./entertainment-provider";

let provider: EntertainmentProvider | null = null;

/** Methods that build URLs synchronously rather than calling TMDB. */
const NOT_CACHED = new Set(["getImageUrl", "getBackdropUrl", "getProfileUrl"]);

/**
 * Caches each provider call's mapped result for an hour, shared by every
 * user and request. The raw TMDB responses are also in Next's fetch cache,
 * but reading from there re-parses the full payload (credits, similar titles,
 * guest stars…) on every request, and payloads over 2 MB — some anime seasons —
 * can't be stored there at all. The mapped results are a fraction of the size.
 * Errors are never cached, so an outage doesn't stick for an hour.
 */
function withCache(inner: EntertainmentProvider): EntertainmentProvider {
  const wrapped = new Map<string, (...args: unknown[]) => Promise<unknown>>();
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop !== "string" || typeof value !== "function" || NOT_CACHED.has(prop)) return value;
      let fn = wrapped.get(prop);
      if (!fn) {
        fn = (...args: unknown[]) =>
          unstable_cache(() => value.apply(target, args), ["tmdb", prop, JSON.stringify(args)], {
            revalidate: 3600,
            tags: ["tmdb"],
          })();
        wrapped.set(prop, fn);
      }
      return fn;
    },
  });
}

export function getEntertainmentProvider(): EntertainmentProvider {
  if (!provider) {
    provider = withCache(new TMDBProvider());
  }
  return provider;
}

export type { EntertainmentProvider };
