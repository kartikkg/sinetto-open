import Link from "next/link";
import { Award, Trophy } from "lucide-react";
import { badgesOf } from "@/lib/community/badges";
import { loadChallenges, refreshAchievements } from "@/lib/community/challenges";
import { getViewer } from "@/lib/social/viewer";
import { BadgeStrip } from "@/components/community/badge-strip";
import { ChallengeCard } from "@/components/community/challenge-card";

export const metadata = { title: "Challenges", description: "Watch challenges: 52 films in a year, horror in October and more. Earn badges as you go." };

export default async function ChallengesPage() {
  const viewer = await getViewer();
  // Where people come to see their progress: always fresh.
  if (viewer) await refreshAchievements(viewer.id, { force: true });
  const [challenges, badges] = await Promise.all([loadChallenges(viewer?.id ?? null), viewer ? badgesOf(viewer.id) : Promise.resolve([])]);
  const mine = challenges.filter((c) => c.joined);
  const others = challenges.filter((c) => !c.joined && c.state !== "over");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Trophy className="h-6 w-6 text-primary" aria-hidden /> Challenges
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Set yourself a goal. What you mark watched, log and review counts automatically, including what you watched before you joined.
      </p>

      {viewer && (
        <section className="mt-6" aria-labelledby="badges">
          <h2 id="badges" className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Award className="h-4 w-4" /> Your badges
          </h2>
          {badges.length > 0 ? (
            <BadgeStrip badges={badges} max={40} />
          ) : (
            <p className="text-sm text-muted-foreground">None yet. Finish a challenge, or watch your first 10 films, to earn one.</p>
          )}
        </section>
      )}

      {mine.length > 0 && (
        <section className="mt-8" aria-labelledby="yours">
          <h2 id="yours" className="mb-3 text-lg font-semibold">
            Yours
          </h2>
          <div className="space-y-3">
            {mine.map((c) => (
              <ChallengeCard key={c.slug} challenge={c} signedIn={!!viewer} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-8" aria-labelledby="open">
        <h2 id="open" className="mb-3 text-lg font-semibold">
          {mine.length > 0 ? "More to join" : "Join one"}
        </h2>
        {others.length === 0 ? (
          <p className="text-sm text-muted-foreground">You&apos;re in every challenge that&apos;s running. Nice.</p>
        ) : (
          <div className="space-y-3">
            {others.map((c) => (
              <ChallengeCard key={c.slug} challenge={c} signedIn={!!viewer} />
            ))}
          </div>
        )}
      </section>

      {!viewer && (
        <p className="mt-8 text-sm text-muted-foreground">
          <Link href="/auth/signin?callbackUrl=/challenges" className="text-primary hover:underline">
            Sign in
          </Link>{" "}
          to join a challenge and track your progress.
        </p>
      )}
    </div>
  );
}
