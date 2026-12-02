"use client";

import { useEffect } from "react";

/**
 * Briefly lights up whatever a link pointed at, such as the comment a
 * notification is about. CSS `:target` can't do this: the app's client-side
 * navigation doesn't update it.
 */
export function HashHighlight() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    el.classList.add("flash-highlight");
    const timer = setTimeout(() => el.classList.remove("flash-highlight"), 2700);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
