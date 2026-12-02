"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { profilePath } from "@/lib/social/usernames";
import { useSocialAction } from "@/lib/social/client";
import { toast } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "./user-avatar";

export interface BlockedAccount {
  username: string;
  name: string | null;
  image: string | null;
}

/**
 * The people you've blocked, so a block can be undone without having to find
 * their profile again.
 */
export function BlockedAccounts({ blocked }: { blocked: BlockedAccount[] }) {
  const act = useSocialAction();
  const router = useRouter();
  const [gone, setGone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const shown = blocked.filter((b) => !gone.includes(b.username));

  async function unblock(username: string) {
    setBusy(username);
    const result = await act(`/api/users/${encodeURIComponent(username)}/block`, "DELETE");
    setBusy(null);
    if (!result.ok) return;
    setGone((g) => [...g, username]);
    toast({ title: `Unblocked @${username}`, description: "You'll see each other again. Any follows between you stay ended." });
    router.refresh();
  }

  if (blocked.length === 0 && gone.length === 0) {
    return <p className="text-sm text-muted-foreground">You haven&apos;t blocked anyone.</p>;
  }

  // The list stays mounted even once it's empty, so the last row gets to
  // slide out before the message replaces it.
  return (
    <>
      {shown.length === 0 && (
        <m.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="text-sm text-muted-foreground">
          You haven&apos;t blocked anyone.
        </m.p>
      )}
      <ul className="stagger">
        <AnimatePresence initial={false}>
          {shown.map((b) => (
            <m.li
              key={b.username}
              exit={{ opacity: 0, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0, x: 24 }}
              transition={{ duration: 0.28 }}
              className="mb-2 flex items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-3"
            >
              <UserAvatar user={b} size="md" />
              <div className="min-w-0 flex-1">
                <Link href={profilePath(b.username)} className="block truncate font-semibold text-white hover:underline">
                  {b.name || `@${b.username}`}
                </Link>
                <p className="truncate text-xs text-muted-foreground">@{b.username}</p>
              </div>
              <Button variant="outline" size="sm" disabled={busy === b.username} onClick={() => unblock(b.username)}>
                Unblock
              </Button>
            </m.li>
          ))}
        </AnimatePresence>
      </ul>
    </>
  );
}
