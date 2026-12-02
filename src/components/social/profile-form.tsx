"use client";
import { APP_NAME, APP_SLUG } from "@/lib/brand";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AtSign, Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";

interface Profile {
  username: string | null;
  bio: string | null;
  activityPublic: boolean;
  watchlistPublic: boolean;
}

function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id={id} className="text-sm font-medium">
          {label}
        </p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
          checked ? "bg-primary" : "bg-white/20"
        )}
      >
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

/**
 * Username, bio and what's public. Joining (no username yet) and editing
 * later use the same form; joining sends people to their new profile.
 */
export function ProfileForm({ profile, next }: { profile: Profile; next?: string }) {
  const router = useRouter();
  const { update } = useSession();
  const joining = !profile.username;
  const [username, setUsername] = useState(profile.username ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [activityPublic, setActivityPublic] = useState(profile.activityPublic);
  const [watchlistPublic, setWatchlistPublic] = useState(profile.watchlistPublic);
  const [check, setCheck] = useState<{ state: "idle" | "checking" | "ok" | "bad"; message?: string }>({ state: "idle" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Availability as they type, debounced.
  useEffect(() => {
    const value = username.trim().toLowerCase();
    if (!value || value === profile.username) {
      setCheck({ state: "idle" });
      return;
    }
    setCheck({ state: "checking" });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/check?username=${encodeURIComponent(value)}`);
        const data = (await res.json()) as { available?: boolean; error?: string };
        setCheck(data.available ? { state: "ok" } : { state: "bad", message: data.error ?? "Not available" });
      } catch {
        setCheck({ state: "idle" });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [username, profile.username]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), bio, activityPublic, watchlistPublic }),
      });
      const data = (await res.json().catch(() => ({}))) as { username?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      await update({ username: data.username });
      if (joining) {
        toast({ title: `Welcome, @${data.username}!`, description: "Your profile is live." });
        router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : `/u/${data.username}`);
      } else {
        toast({ title: "Profile saved" });
      }
      router.refresh();
    } catch {
      setError(`Couldn't reach ${APP_NAME}. Check your connection and try again.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="username" className="text-sm font-medium">
          Username
        </label>
        <div className="relative">
          <AtSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
            maxLength={30}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            className="pl-9 pr-9"
            aria-describedby="username-hint"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            {check.state === "checking" && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            {check.state === "ok" && <Check className="h-4 w-4 text-emerald-400" aria-label="Available" />}
            {check.state === "bad" && <X className="h-4 w-4 text-red-400" aria-label="Not available" />}
          </span>
        </div>
        <p id="username-hint" className={cn("text-xs", check.state === "bad" ? "text-red-400" : "text-muted-foreground")}>
          {check.state === "bad" ? check.message : `Your profile will be at ${APP_SLUG}/u/${username.trim().toLowerCase() || "you"}`}
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="bio" className="text-sm font-medium">
          Bio <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={300}
          rows={3}
          placeholder="Favourite directors, guilty pleasures, what you're watching…"
          className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
        />
      </div>

      <div className="space-y-4 rounded-xl border border-border p-4">
        <p className="text-sm text-muted-foreground">
          Reviews and public lists are always visible on your profile. You can keep these to yourself:
        </p>
        <Switch
          checked={activityPublic}
          onChange={setActivityPublic}
          label="Show what I watch and rate"
          description="Films and episodes you mark watched, and your ratings, on your profile and in followers' feeds."
        />
        <Switch checked={watchlistPublic} onChange={setWatchlistPublic} label="Show my watchlist" description="The titles in My List, on your profile." />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      <Button type="submit" disabled={saving || check.state === "bad" || check.state === "checking" || !username.trim()}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {joining ? "Join the community" : "Save profile"}
      </Button>
    </form>
  );
}
