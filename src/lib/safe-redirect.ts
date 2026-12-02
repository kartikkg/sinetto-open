/**
 * Returns a same-site path for post-login navigation, or the fallback.
 *
 * `callbackUrl` comes straight from the address bar, so an unchecked value let
 * a genuine Sinetto sign-in link forward the user to any website. Only
 * relative paths on this origin are accepted; resolving against a fixed base
 * catches tricks like "//evil.com", "/\\evil.com" and tab-split schemes.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || !raw.startsWith("/")) return fallback;

  const base = "http://sinetto.internal";
  try {
    const url = new URL(raw, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
