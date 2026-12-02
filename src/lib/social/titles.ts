/** A stored release or first-air date as a year label. Dates are calendar dates stored at UTC midnight. */
export function yearOf(date: Date | null | undefined): string | undefined {
  return date ? String(date.getUTCFullYear()) : undefined;
}
