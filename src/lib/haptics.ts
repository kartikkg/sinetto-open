/**
 * A short vibration to confirm a tracking action on phones that support it
 * (Android browsers; iOS Safari has no Vibration API). Skipped for mouse users
 * and anyone who has asked for reduced motion.
 */
export function haptic(pattern: number | number[] = 12) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Blocked without a user gesture in some browsers; purely decorative.
  }
}
