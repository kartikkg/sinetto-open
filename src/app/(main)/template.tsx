"use client";

import { useEffect, useState } from "react";
import * as m from "motion/react-m";
import { easeOut } from "@/lib/motion";

// Becomes true once the first page in this tab has mounted.
let landed = false;

/**
 * Eases each page in when moving between pages. The page a visitor lands on
 * is left alone: it is server-rendered, and fading it in would only delay its
 * first paint (and Largest Contentful Paint).
 */
export default function MainTemplate({ children }: { children: React.ReactNode }) {
  const [animate] = useState(() => typeof window !== "undefined" && landed);
  useEffect(() => {
    landed = true;
  }, []);

  return (
    <m.div
      initial={animate ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: easeOut }}
    >
      {children}
    </m.div>
  );
}
