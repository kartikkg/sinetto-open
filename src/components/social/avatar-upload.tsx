"use client";
import { APP_NAME } from "@/lib/brand";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { UserAvatar } from "./user-avatar";

/** Upload, replace or remove a profile photo. */
export function AvatarUpload({ user }: { user: { name: string | null; username: string | null; image: string | null } }) {
  const router = useRouter();
  const { update } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState(user.image);
  const [busy, setBusy] = useState(false);

  async function send(method: "POST" | "DELETE", file?: File) {
    setBusy(true);
    try {
      const body = file ? new FormData() : undefined;
      if (file) body!.append("file", file);
      const res = await fetch("/api/user/avatar", { method, body });
      const data = (await res.json().catch(() => ({}))) as { image?: string | null; error?: string };
      if (!res.ok) {
        toast({ title: data.error ?? "Couldn't update your photo", variant: "destructive" });
        return;
      }
      setImage(data.image ?? null);
      await update({ image: data.image ?? null });
      toast({ title: file ? "Photo updated" : "Photo removed" });
      router.refresh();
    } catch {
      toast({ title: `Couldn't reach ${APP_NAME}. Check your connection and try again.`, variant: "destructive" });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <UserAvatar user={{ ...user, image }} size="lg" />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60">
            <Loader2 className="h-6 w-6 animate-spin" />
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
          className="sr-only"
          id="avatar-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void send("POST", file);
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()} className="gap-1.5">
          <Camera className="h-4 w-4" />
          {image ? "Change photo" : "Upload photo"}
        </Button>
        {image && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => send("DELETE")}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
