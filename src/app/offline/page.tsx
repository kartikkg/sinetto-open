import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <WifiOff className="h-12 w-12 text-muted-foreground" />
      <h1 className="mt-6 text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        {APP_NAME} needs a connection. Check your network and try again.
      </p>
      <Link
        href="/"
        className="mt-6 rounded bg-white px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-white/80"
      >
        Try again
      </Link>
    </div>
  );
}
