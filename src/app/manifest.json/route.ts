import { APP_NAME } from "@/lib/brand";

/**
 * The web app manifest, at /manifest.json, which makes the site installable.
 * It's built from code rather than kept in public/ so it carries APP_NAME.
 * Built once at build time, like a static file.
 */
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: `${APP_NAME} — Track Movies & TV`,
      short_name: APP_NAME,
      description: "Track what you watch, discover what's next, and never miss a new episode.",
      start_url: "/discover",
      scope: "/",
      display: "standalone",
      display_override: ["standalone", "minimal-ui"],
      orientation: "portrait-primary",
      background_color: "#090a0e",
      theme_color: "#090a0e",
      categories: ["entertainment", "lifestyle"],
      icons: [
        { src: "/images/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/images/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/images/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
        { src: "/images/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [
        {
          name: "My List",
          short_name: "My List",
          url: "/watchlist",
          icons: [{ src: "/images/icon-192.png", sizes: "192x192" }],
        },
        {
          name: "New & Popular",
          short_name: "Discover",
          url: "/discover",
          icons: [{ src: "/images/icon-192.png", sizes: "192x192" }],
        },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
