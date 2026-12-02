"use client";

import { useRouter } from "next/navigation";
import { Composer } from "./composer";

/** The composer on its own page; after posting, the post opens. */
export function ComposePage() {
  const router = useRouter();
  return <Composer autoFocus onPosted={(id) => router.push(`/posts/${id}`)} />;
}
