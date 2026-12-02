import { APP_NAME } from "@/lib/brand";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { auth } from "@/lib/auth";
import { getWrapped } from "@/lib/wrapped";
import { yearIn } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { WrappedStory } from "@/components/wrapped/wrapped-story";

export const metadata = { title: "Wrapped" };

interface Props {
  searchParams: Promise<{ year?: string }>;
}

export default async function WrappedPage({ searchParams }: Props) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/auth/signin?callbackUrl=/statistics/wrapped");

  // "This year" is the viewer's: on New Year's Eve it may already be next year for them.
  const timeZone = await getViewerTimeZone();
  const current = yearIn(Date.now(), timeZone);
  const { year: raw } = await searchParams;
  // Validated before anything streams, so a bad year is a real 404.
  if (raw !== undefined && (!/^\d{4}$/.test(raw) || Number(raw) < 1990 || Number(raw) > current)) notFound();
  const year = raw ? Number(raw) : current;

  return (
    <Suspense fallback={<Rewinding year={year} />}>
      <Wrapped userId={userId} year={year} timeZone={timeZone} />
    </Suspense>
  );
}

async function Wrapped({ userId, year, timeZone }: { userId: string; year: number; timeZone: string }) {
  const data = await getWrapped(userId, year, timeZone);

  if (!data) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <Sparkles className="h-10 w-10 text-primary" />
        <h1 className="mt-4 text-2xl font-bold">Nothing logged in {year}</h1>
        <p className="mt-2 text-muted-foreground">
          Mark episodes and films as watched and your Wrapped builds itself as the year goes on.
        </p>
        <Link href="/statistics" className="mt-6 font-semibold text-white can-hover:hover:underline">
          Back to statistics
        </Link>
      </div>
    );
  }

  return <WrappedStory data={data} />;
}

function Rewinding({ year }: { year: number }) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-gradient-to-br from-amber-500 via-orange-600 to-rose-700 text-white">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-white/80">{APP_NAME} Wrapped</p>
      <p className="mt-3 animate-pulse text-6xl font-black motion-reduce:animate-none">{year}</p>
      <p className="mt-4 text-white/85">Rewinding your year…</p>
    </div>
  );
}
