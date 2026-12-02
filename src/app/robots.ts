import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/** Catalogue pages are public; anything personal or internal stays out of search engines. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/static-home/",
        "/statistics",
        "/profile",
        "/settings",
        "/notifications",
        "/for-you",
        "/watchlist",
        "/search",
        "/join",
        "/admin",
        "/feed",
        "/messages",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
