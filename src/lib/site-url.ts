/**
 * The public address of the site, for absolute links (sitemap, robots,
 * metadata, password-reset emails).
 *
 * AUTH_URL when it's set. On Vercel it can be left out: the project's
 * production address (which Vercel provides) is used instead, so a one-click
 * deploy works before anyone knows what its address will be.
 */
const vercelProduction = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : undefined;

export const SITE_URL = (process.env.AUTH_URL || vercelProduction || "http://localhost:3000").replace(/\/+$/, "");
