"use client";

import { ErrorView } from "@/components/error-view";

// Pages outside the main layout: sign-in, sign-up, offline.
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView {...props} />;
}
