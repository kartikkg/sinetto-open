import { APP_NAME } from "@/lib/brand";
import Link from "next/link";

/** The centred card every auth page sits in: wordmark, a line of context, content. */
export function AuthShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_center,_hsl(var(--primary)/0.10),_transparent_60%)]" />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center">
          <Link href="/" className="text-3xl font-extrabold uppercase tracking-tighter text-primary">
            {APP_NAME}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <div className="rounded border border-border bg-card p-8 shadow-xl">{children}</div>
      </div>
    </div>
  );
}
