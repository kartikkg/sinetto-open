"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { REPORT_REASONS, type ReportReason, type ReportTarget } from "@/lib/social/moderation-reasons";

const NOUN: Record<ReportTarget, string> = { USER: "profile", LIST: "list", REVIEW: "review", COMMENT: "comment", POST: "post", CLUB: "club" };

export function ReportDialog({
  open,
  onOpenChange,
  target,
  targetId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ReportTarget;
  targetId: string;
}) {
  const act = useSocialAction();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    const result = await act("/api/reports", "POST", { targetType: target, targetId, reason, details: details || undefined });
    setBusy(false);
    if (!result.ok) return;
    onOpenChange(false);
    setReason(null);
    setDetails("");
    toast({ title: "Thanks for telling us", description: "A moderator will look at it." });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Report this {NOUN[target]}</DialogTitle>
            <DialogDescription>What&apos;s wrong with it? Reports are private: they won&apos;t know it was you.</DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-1.5">
            <legend className="sr-only">Reason</legend>
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((key) => (
              <label key={key} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-white/5">
                <input type="radio" name="reason" value={key} checked={reason === key} onChange={() => setReason(key)} className="accent-primary" />
                {REPORT_REASONS[key]}
              </label>
            ))}
          </fieldset>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Anything that would help (optional)"
            className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
          />
          <DialogFooter>
            <Button type="submit" disabled={!reason || busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Send report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
