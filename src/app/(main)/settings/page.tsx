import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, FileUp, Settings } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { disabledTypes, NOTIFICATION_TYPES, type NotificationType } from "@/lib/notifications";
import {
  AccountForm,
  DeleteAccount,
  NotificationSettings,
  PasswordForm,
  Section,
} from "@/components/settings/settings-sections";
import { ProfileForm } from "@/components/social/profile-form";
import { Button } from "@/components/ui/button";
import { AvatarUpload } from "@/components/social/avatar-upload";
import { BlockedAccounts } from "@/components/social/blocked-accounts";
import { ExtrasSettings, type PinCandidate } from "@/components/extras/extras-settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await auth();
  // A user id, not just a session object (see statistics/page.tsx).
  const userId = session?.user?.id;
  if (!userId) redirect("/auth/signin?callbackUrl=/settings");

  const [user, off, blocks] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        username: true,
        image: true,
        bio: true,
        activityPublic: true,
        watchlistPublic: true,
        accounts: { select: { provider: true } },
        calendarToken: true,
        bannerImage: true,
        profilePins: { orderBy: { position: "asc" }, select: { movie: { select: { externalId: true } }, show: { select: { externalId: true } } } },
        favorites: {
          orderBy: { createdAt: "desc" },
          take: 48,
          select: { movie: { select: { externalId: true, title: true, posterPath: true } }, show: { select: { externalId: true, name: true, posterPath: true } } },
        },
      },
    }),
    disabledTypes(userId),
    prisma.block.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "desc" },
      select: { blocked: { select: { username: true, name: true, image: true } } },
    }),
  ]);
  if (!user) redirect("/auth/signout");

  const pinCandidates: PinCandidate[] = user.favorites.flatMap((f): PinCandidate[] =>
    f.movie
      ? [{ kind: "movie", id: f.movie.externalId, name: f.movie.title, posterPath: f.movie.posterPath }]
      : f.show
        ? [{ kind: "tv", id: f.show.externalId, name: f.show.name, posterPath: f.show.posterPath }]
        : []
  );
  const pinned = user.profilePins.flatMap((p) => (p.movie ? [`movie:${p.movie.externalId}`] : p.show ? [`tv:${p.show.externalId}`] : []));
  const providers = new Set(user.accounts.map((a) => a.provider));
  const hasPassword = providers.has("credentials");
  const hasGoogle = providers.has("google");

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center gap-3 mb-8">
        <Settings className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">Settings</h1>
      </div>

      <div className="space-y-6">
        <Section
          id="profile"
          title="Community profile"
          description={user.username ? undefined : "You haven't joined yet: nothing about you is public until you choose a username."}
        >
          <div className="mb-6">
            <AvatarUpload user={{ name: user.name, username: user.username, image: user.image }} />
          </div>
          <ProfileForm profile={{ username: user.username, bio: user.bio, activityPublic: user.activityPublic, watchlistPublic: user.watchlistPublic }} />
        </Section>

        <Section id="extras" title="Calendar and profile extras">
          <ExtrasSettings
            calendarPath={user.calendarToken ? `/api/calendar/${user.calendarToken}.ics` : null}
            banner={user.bannerImage}
            candidates={pinCandidates}
            pinned={pinned}
          />
        </Section>

        <Section title="Account">
          <AccountForm name={user.name ?? ""} email={user.email} />
        </Section>

        <Section title="Password" description={hasGoogle && hasPassword ? "You can sign in with Google or with your password." : undefined}>
          <PasswordForm hasPassword={hasPassword} hasGoogle={hasGoogle} />
        </Section>

        <Section id="notifications" title="Notifications" description={`What ${APP_NAME} tells you about, under the bell.`}>
          <NotificationSettings
            types={(Object.keys(NOTIFICATION_TYPES) as NotificationType[]).map((type) => ({
              type,
              ...NOTIFICATION_TYPES[type],
              enabled: !off.has(type),
            }))}
          />
        </Section>

        <Section id="blocked" title="Blocked accounts" description="Blocked people can't see your profile, lists or reviews, and you can't see theirs.">
          <BlockedAccounts blocked={blocks.flatMap((b) => (b.blocked.username ? [{ ...b.blocked, username: b.blocked.username }] : []))} />
        </Section>

        <Section id="data" title="Your data" description={`Bring your history from another app, or take everything you've put into ${APP_NAME} with you. Both free.`}>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/import">
                <FileUp className="h-4 w-4" /> Import from TV Time or Letterboxd
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href="/api/user/export" download>
                <Download className="h-4 w-4" /> Download my data
              </a>
            </Button>
          </div>
        </Section>

        <Section title="Delete account">
          <DeleteAccount email={user.email} hasPassword={hasPassword} />
        </Section>
      </div>
    </div>
  );
}
