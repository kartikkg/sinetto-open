import type { NextConfig } from "next";

/** Auth.js's session cookie, over http and https, whole or split into chunks. */

/**
 * Sent with every response. Deliberately no full Content-Security-Policy: a
 * script policy needs per-request nonces, which would make every cached page
 * dynamic. These cover framing, sniffing, referrers and HTTPS.
 */
const securityHeaders = [
  // Nobody can put Sinetto in an iframe to trick clicks.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  // Browsers ignore this over plain HTTP (localhost), and honour it once live.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Loaded at runtime by the DNS override in instrumentation; webpack can't bundle it.
  // The libSQL client (Turso) loads a native module per platform, so it isn't bundled either.
  serverExternalPackages: ["undici", "@libsql/client", "@prisma/adapter-libsql", "libsql"],
  poweredByHeader: false,
  images: {
    // Images load straight from TMDB's CDN at a TMDB size instead of being
    // resized by this server; see the loader for details.
    loader: "custom",
    loaderFile: "./src/lib/tmdb-image-loader.ts",
    // The srcset candidates. Each maps onto a TMDB size, so there's no point
    // offering widths the loader would round to the same file.
    imageSizes: [92, 185],
    deviceSizes: [342, 500, 780, 1280, 1920],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // There's no home page: the app opens on Discover. Temporary, so browsers
  // don't remember it for good.
  async redirects() {
    return [{ source: "/", destination: "/discover", permanent: false }];
  },
};

export default nextConfig;
