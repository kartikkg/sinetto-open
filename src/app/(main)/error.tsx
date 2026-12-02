"use client";

import { ErrorView } from "@/components/error-view";

// Inside the main layout, so the navbar stays and people can move on.
export default function MainError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView {...props} />;
}
