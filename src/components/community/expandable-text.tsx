"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { RichText } from "./rich-text";

const LIMIT = 420;

/** Long text cut at a word near `LIMIT`, with a button to read the rest. */
export function ExpandableText({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LIMIT + 80;
  const cut = long ? text.slice(0, text.lastIndexOf(" ", LIMIT) > LIMIT - 80 ? text.lastIndexOf(" ", LIMIT) : LIMIT).trimEnd() : text;
  return (
    <div className={cn("space-y-1", className)}>
      <RichText text={open || !long ? text : `${cut}…`} />
      {long && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-xs font-medium text-primary hover:underline">
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
