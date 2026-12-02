"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";

export function ModerationActions({ reportId, targetType, exists }: { reportId: string; targetType: string; exists: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function decide(action: "DISMISS" | "REMOVE" | "SUSPEND", confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    const result = await act(`/api/admin/reports/${reportId}`, "POST", { action });
    setBusy(false);
    if (!result.ok) return;
    toast({ title: action === "DISMISS" ? "Report dismissed" : action === "REMOVE" ? "Content removed" : "Account suspended" });
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("DISMISS")}>
        Dismiss
      </Button>
      {exists && targetType !== "USER" && (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("REMOVE", "Delete this content for everyone?")}>
          Remove content
        </Button>
      )}
      {exists && (
        <Button size="sm" variant="destructive" disabled={busy} onClick={() => decide("SUSPEND", "Suspend this account? They won't be able to post, and everything they've posted is hidden.")}>
          Suspend {targetType === "USER" ? "account" : "author"}
        </Button>
      )}
    </div>
  );
}

export function RestoreUserButton({ userId }: { userId: string }) {
  const act = useSocialAction();
  const router = useRouter();
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        const result = await act(`/api/admin/users/${userId}`, "POST", { suspended: false });
        if (result.ok) {
          toast({ title: "Account restored" });
          router.refresh();
        }
      }}
    >
      Restore
    </Button>
  );
}
