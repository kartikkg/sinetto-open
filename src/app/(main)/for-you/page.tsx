import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { auth } from "@/lib/auth";
import { FEED_START, getFeedBatch } from "@/lib/recommendations";
import { InfiniteFeedGrid } from "@/components/recommendations/infinite-feed-grid";

export const metadata = { title: "For You" };

async function Feed({ userId }: { userId: string }) {
  let batch;
  try {
    batch = await getFeedBatch(userId, FEED_START, 24);
  } catch {
    return (
      <p className="py-20 text-center text-sm text-muted-foreground">
        Couldn&apos;t load recommendations right now. Please try again.
      </p>
    );
  }

  if (batch.items.length === 0) {
    return (
      <div className="py-20 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="mt-4 text-xl font-semibold">Your feed builds as you track</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Mark an episode or film as watched, or save something to your list, and
          recommendations based on it will start appearing here.
        </p>
        <Link href="/discover" className="mt-4 inline-block font-medium text-white hover:underline">
          Find something to watch →
        </Link>
      </div>
    );
  }

  // Lit by the first recommendation.
  const first = batch.items.find((f) => f.item.backdropPath || f.item.posterPath)?.item;
  return (
    <>
      <SetAmbient src={first ? ambientArt(first.backdropPath, first.posterPath) : null} />
      <InfiniteFeedGrid initialItems={batch.items} initialCursor={batch.nextCursor} />
    </>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 15 }).map((_, i) => (
        <div key={i} className="backdrop-aspect skeleton rounded" />
      ))}
    </div>
  );
}

export default async function ForYouPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin?callbackUrl=/for-you");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center gap-3">
        <Sparkles className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">For You</h1>
          <p className="text-sm text-muted-foreground">
            Picked from what you&apos;ve watched and saved — keep scrolling.
          </p>
        </div>
      </div>

      <Suspense fallback={<GridSkeleton />}>
        <Feed userId={session.user.id} />
      </Suspense>
    </div>
  );
}
