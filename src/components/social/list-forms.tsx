"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { cn } from "@/lib/utils";

export interface ListDetails {
  id?: string;
  title: string;
  description: string;
  visibility: "PUBLIC" | "PRIVATE";
  ranked: boolean;
}

function ListForm({
  initial,
  canBePublic,
  submitLabel,
  onSubmit,
}: {
  initial: ListDetails;
  canBePublic: boolean;
  submitLabel: string;
  onSubmit: (details: ListDetails) => Promise<boolean>;
}) {
  const [details, setDetails] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ListDetails>(key: K, value: ListDetails[K]) => setDetails((d) => ({ ...d, [key]: value }));

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(details);
        setBusy(false);
      }}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <label htmlFor="list-title" className="text-sm font-medium">
          Name
        </label>
        <Input id="list-title" value={details.title} onChange={(e) => set("title", e.target.value)} maxLength={100} required placeholder="e.g. Rainy Sunday comfort watches" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="list-description" className="text-sm font-medium">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="list-description"
          value={details.description}
          onChange={(e) => set("description", e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Who can see it</legend>
        {(["PUBLIC", "PRIVATE"] as const).map((v) => (
          <label key={v} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm", details.visibility === v ? "border-primary/60 bg-primary/5" : "border-border", v === "PUBLIC" && !canBePublic && "cursor-not-allowed opacity-50")}>
            <input type="radio" name="visibility" className="mt-1 accent-primary" checked={details.visibility === v} disabled={v === "PUBLIC" && !canBePublic} onChange={() => set("visibility", v)} />
            <span>
              <span className="block font-medium">{v === "PUBLIC" ? "Public" : "Private"}</span>
              <span className="text-muted-foreground">
                {v === "PUBLIC" ? (canBePublic ? "On your profile, in search and feeds. Anyone with the link can see it." : "Choose a username first to share lists.") : "Only you, and people you invite to edit it."}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" checked={details.ranked} onChange={(e) => set("ranked", e.target.checked)} className="h-4 w-4 accent-primary" />
        Number the titles, like a ranking
      </label>
      <DialogFooter>
        <Button type="submit" disabled={busy || !details.title.trim()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** "New list" on the Lists page (also opened by ?new=1). */
export function NewListButton({ canBePublic }: { canBePublic: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1") setOpen(true);
  }, [params]);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> New list
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New list</DialogTitle>
            <DialogDescription>Add titles from any film or series page, or search on the list itself.</DialogDescription>
          </DialogHeader>
          <ListForm
            initial={{ title: "", description: "", visibility: canBePublic ? "PUBLIC" : "PRIVATE", ranked: false }}
            canBePublic={canBePublic}
            submitLabel="Create list"
            onSubmit={async (d) => {
              const result = await act<{ id: string }>("/api/lists", "POST", d);
              if (!result.ok || !result.data) return false;
              setOpen(false);
              router.push(`/lists/${result.data.id}`);
              return true;
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EditListButton({ list, canBePublic }: { list: ListDetails & { id: string }; canBePublic: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Edit details
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit list</DialogTitle>
          </DialogHeader>
          <ListForm
            initial={list}
            canBePublic={canBePublic || list.visibility === "PUBLIC"}
            submitLabel="Save"
            onSubmit={async ({ title, description, visibility, ranked }) => {
              const result = await act(`/api/lists/${list.id}`, "PATCH", { title, description, visibility, ranked });
              if (!result.ok) return false;
              setOpen(false);
              toast({ title: "List updated" });
              router.refresh();
              return true;
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
