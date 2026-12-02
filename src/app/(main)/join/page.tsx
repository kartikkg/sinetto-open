import Link from "next/link";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { getViewer } from "@/lib/social/viewer";
import { ProfileForm } from "@/components/social/profile-form";
import { AvatarUpload } from "@/components/social/avatar-upload";

export const metadata = { title: "Join the community" };

interface Props {
  searchParams: Promise<{ next?: string }>;
}

export default async function JoinPage({ searchParams }: Props) {
  const viewer = await getViewer();
  const { next } = await searchParams;
  // Only paths inside the app, so a crafted ?next= can't bounce people off-site.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  if (!viewer) redirect(`/auth/signin?callbackUrl=${encodeURIComponent("/join")}`);
  // Signing in with Google lands here too; people who already joined carry on
  // to wherever they were going.
  if (viewer.username) redirect(safeNext ?? `/u/${viewer.username}`);

  const profile = await prisma.user.findUnique({
    where: { id: viewer.id },
    select: { name: true, image: true, username: true, bio: true, activityPublic: true, watchlistPublic: true },
  });

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <Users className="h-10 w-10 text-primary" />
      <h1 className="mt-4 text-3xl font-bold">Join the community</h1>
      <p className="mt-2 text-muted-foreground">
        Pick a username to get a profile, follow people, make and share lists, and write reviews. Until you do, everything you
        track stays private.
      </p>
      <div className="mt-8 rounded-2xl border border-border bg-card p-6">
        <div className="mb-6">
          <AvatarUpload user={{ name: profile!.name, username: null, image: profile!.image }} />
        </div>
        <ProfileForm profile={profile!} next={next} />
      </div>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        <Link href={safeNext ?? "/"} className="hover:text-white hover:underline">
          Skip for now
        </Link>{" "}
        — you can join from Settings whenever you like.
      </p>
    </div>
  );
}
