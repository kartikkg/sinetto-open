"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Copy, ImagePlus, Loader2, Pin, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { getImageUrl } from "@/lib/tmdb-images";
import { useSocialAction } from "@/lib/social/client";
import { cn } from "@/lib/utils";

export interface PinCandidate {
  kind: "movie" | "tv";
  id: string;
  name: string;
  posterPath: string | null;
}

function Row({ icon: Icon, title, body, children }: { icon: typeof Pin; title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-b border-white/10 pb-5 last:border-0 last:pb-0">
      <div className="flex gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">{body}</p>
        </div>
      </div>
      <div className="pl-8">{children}</div>
    </div>
  );
}

function CalendarFeed({ initialPath }: { initialPath: string | null }) {
  const act = useSocialAction();
  const [path, setPath] = useState(initialPath);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // The address is only known in the browser; set after mount so the server and first render agree.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = path ? `${origin}${path}` : null;

  async function make() {
    if (path && !window.confirm("Make a new link? The old one stops working, so calendars using it need the new one.")) return;
    setBusy(true);
    const result = await act<{ path: string }>("/api/user/calendar", "POST");
    setBusy(false);
    if (result.ok && result.data) setPath(result.data.path);
  }
  async function off() {
    setBusy(true);
    const result = await act("/api/user/calendar", "DELETE");
    setBusy(false);
    if (result.ok) setPath(null);
  }
  async function copy() {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!url) {
    return (
      <Button size="sm" onClick={make} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />} Create my calendar link
      </Button>
    );
  }
  const webcal = url.replace(/^https?:/, "webcal:");
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Your calendar link" className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 text-xs text-muted-foreground" />
        <Button size="sm" variant="outline" onClick={copy} aria-label="Copy link">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer">
            Add to Google Calendar
          </a>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href={webcal}>Add to Apple Calendar</a>
        </Button>
        <Button size="sm" variant="ghost" onClick={make} disabled={busy}>
          <RefreshCw className="h-4 w-4" /> New link
        </Button>
        <Button size="sm" variant="ghost" onClick={off} disabled={busy}>
          Turn off
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Keep this link private: anyone with it can see what you&apos;re watching next.</p>
    </div>
  );
}

function Banner({ initial }: { initial: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [banner, setBanner] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/user/banner", { method: "POST", body: form }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { bannerImage?: string; error?: string } | null;
    setBusy(false);
    if (!res?.ok || !data?.bannerImage) return toast({ title: data?.error ?? "Couldn't upload that image", variant: "destructive" });
    setBanner(data.bannerImage);
    toast({ title: "Banner updated" });
    router.refresh();
  }
  async function remove() {
    setBusy(true);
    const res = await fetch("/api/user/banner", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setBanner(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-2">
      {banner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner} alt="Your profile banner" className="aspect-[3/1] w-full max-w-md rounded-lg object-cover" />
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {banner ? "Change banner" : "Upload a banner"}
        </Button>
        {banner && (
          <Button size="sm" variant="ghost" onClick={remove} disabled={busy}>
            <Trash2 className="h-4 w-4" /> Remove
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Wide images work best: it&apos;s cropped to 3:1.</p>
    </div>
  );
}

function Pins({ candidates, initial }: { candidates: PinCandidate[]; initial: string[] }) {
  const act = useSocialAction();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(initial);
  const [saving, setSaving] = useState(false);
  const key = (c: PinCandidate) => `${c.kind}:${c.id}`;

  function toggle(k: string) {
    setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= 4 ? p : [...p, k]));
  }
  async function save() {
    setSaving(true);
    const items = picked.map((k) => {
      const [kind, id] = k.split(":");
      return { kind, id };
    });
    const result = await act("/api/user/pins", "PUT", { items });
    setSaving(false);
    if (result.ok) {
      toast({ title: picked.length ? "Favourites pinned" : "Pins cleared" });
      router.refresh();
    }
  }

  if (candidates.length === 0) {
    return <p className="text-sm text-muted-foreground">Heart a few films or series first; you pick your pins from your favourites.</p>;
  }
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
        {candidates.map((c) => {
          const k = key(c);
          const position = picked.indexOf(k);
          return (
            <li key={k}>
              <button
                type="button"
                onClick={() => toggle(k)}
                aria-pressed={position >= 0}
                title={c.name}
                className={cn("relative block aspect-[2/3] w-full overflow-hidden rounded bg-secondary ring-2 transition", position >= 0 ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100")}
              >
                {c.posterPath && <Image src={getImageUrl(c.posterPath, "w185")} alt={c.name} fill sizes="90px" className="object-cover" />}
                {position >= 0 && (
                  <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{position + 1}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save pins
        </Button>
        <span className="text-xs text-muted-foreground">{picked.length} of 4 chosen, in the order you tap them</span>
      </div>
    </div>
  );
}

/** The calendar feed and profile extras, in Settings. */
export function ExtrasSettings(props: {
  calendarPath: string | null;
  banner: string | null;
  candidates: PinCandidate[];
  pinned: string[];
}) {
  return (
    <div className="space-y-5">
      <Row icon={CalendarDays} title="Calendar feed" body="Upcoming episodes and film releases in Google or Apple Calendar. It updates itself.">
        <CalendarFeed initialPath={props.calendarPath} />
      </Row>
      <Row icon={ImagePlus} title="Profile banner" body="A wide image across the top of your profile.">
        <Banner initial={props.banner} />
      </Row>
      <Row icon={Pin} title="Pinned favourites" body="Up to four favourites at the top of your profile.">
        <Pins candidates={props.candidates} initial={props.pinned} />
      </Row>
    </div>
  );
}
