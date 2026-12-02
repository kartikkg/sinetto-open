import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * The entry points worth indexing. Individual titles are reachable from these
 * and change constantly, so they're left to crawling rather than listed.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: Array<{ path: string; changeFrequency: "daily" | "monthly"; priority: number }> = [
    { path: "/discover", changeFrequency: "daily", priority: 1 },
    { path: "/movies", changeFrequency: "daily", priority: 0.8 },
    { path: "/shows", changeFrequency: "daily", priority: 0.8 },
    { path: "/calendar", changeFrequency: "daily", priority: 0.6 },
    { path: "/lists", changeFrequency: "daily", priority: 0.7 },
    { path: "/terms", changeFrequency: "monthly", priority: 0.2 },
    { path: "/privacy", changeFrequency: "monthly", priority: 0.2 },
  ];
  return pages.map(({ path, ...rest }) => ({ url: `${SITE_URL}${path}`, ...rest }));
}
