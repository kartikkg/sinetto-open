const BASE = "https://image.tmdb.org/t/p";

export function getImageUrl(path: string | null | undefined, size = "w500"): string {
  if (!path) return "/images/poster-placeholder.jpg";
  return `${BASE}/${size}${path}`;
}

export function getBackdropUrl(path: string | null | undefined, size = "w1280"): string {
  if (!path) return "/images/backdrop-placeholder.jpg";
  return `${BASE}/${size}${path}`;
}

export function getProfileUrl(path: string | null | undefined, size = "w185"): string {
  if (!path) return "/images/person-placeholder.jpg";
  return `${BASE}/${size}${path}`;
}

export function getStillUrl(path: string | null | undefined, size = "w300"): string {
  if (!path) return "/images/still-placeholder.jpg";
  return `${BASE}/${size}${path}`;
}
