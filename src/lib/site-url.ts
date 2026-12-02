/** The public address of the site, for absolute links (sitemap, robots, metadata). */
export const SITE_URL = (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
