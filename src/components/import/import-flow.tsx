"use client";
import { APP_NAME } from "@/lib/brand";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileUp, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readZipTextFiles } from "@/lib/import/zip";
import { fromLetterboxd, fromTvTime, type ImportItem, type ImportPlan } from "@/lib/import/sources";
import { cn } from "@/lib/utils";

type Source = "letterboxd" | "tvtime";

const SOURCES: Record<Source, { name: string; how: string }> = {
  letterboxd: {
    name: "Letterboxd",
    how: "On Letterboxd: Settings → Import & Export → Export your data. Choose the ZIP it gives you (or the CSV files inside it).",
  },
  tvtime: {
    name: "TV Time",
    how: "Choose the ZIP from TV Time's data export (or the CSV files inside it). TV Time closed in July 2026; if you saved your export before then, it works here.",
  },
};

const BATCH = 40;

interface Totals {
  films: number;
  episodes: number;
  watchlist: number;
  ratings: number;
  rewatches: number;
}

/** Reads another app's export in the browser, then imports it in batches, showing progress and anything unmatched. */
export function ImportFlow() {
  const [source, setSource] = useState<Source>("letterboxd");
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function reset(next: Source) {
    setSource(next);
    setPlan(null);
    setError("");
    setTotals(null);
    setUnmatched([]);
    setFinished(false);
    setProgress(null);
  }

  async function read(fileList: FileList | null) {
    if (!fileList?.length) return;
    setReading(true);
    setError("");
    setPlan(null);
    try {
      const files = new Map<string, string>();
      for (const file of Array.from(fileList)) {
        if (/\.zip$/i.test(file.name)) {
          if (typeof DecompressionStream === "undefined") throw new Error("This browser can't open ZIP files. Unzip it and choose the CSV files instead.");
          for (const [name, text] of await readZipTextFiles(file, (n) => /\.csv$/i.test(n))) files.set(name, text);
        } else if (/\.csv$/i.test(file.name)) {
          files.set(file.name, await file.text());
        }
      }
      if (files.size === 0) throw new Error("No CSV files found in what you chose.");
      const next = source === "letterboxd" ? fromLetterboxd(files) : fromTvTime(files);
      if (next.items.length + next.rewatches.length === 0) throw new Error(`Nothing we recognise from ${SOURCES[source].name} in those files.`);
      setPlan(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read those files.");
    } finally {
      setReading(false);
    }
  }

  async function run() {
    if (!plan) return;
    const batches: ImportItem[][] = [];
    // Rewatches go last, in their own batches, once the films they refer to are in.
    for (const group of [plan.items, plan.rewatches]) for (let i = 0; i < group.length; i += BATCH) batches.push(group.slice(i, i + BATCH));
    const sum: Totals = { films: 0, episodes: 0, watchlist: 0, ratings: 0, rewatches: 0 };
    const missed: string[] = [];
    setProgress({ done: 0, total: batches.length });
    setTotals(sum);

    for (let i = 0; i < batches.length; i++) {
      let attempt = 0;
      for (;;) {
        const res = await fetch("/api/user/import/external", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, items: batches[i] }),
        }).catch(() => null);
        const data = (await res?.json().catch(() => null)) as (Totals & { unmatched?: string[]; error?: string }) | null;
        if (res?.ok && data) {
          for (const k of Object.keys(sum) as Array<keyof Totals>) sum[k] += data[k] ?? 0;
          missed.push(...(data.unmatched ?? []));
          break;
        }
        // Rate limit or a network blip: wait and try the same batch again a few times.
        if (attempt++ >= 3) {
          setError(data?.error ?? "The import stopped part-way. Run it again: anything already imported is skipped.");
          setProgress(null);
          setTotals({ ...sum });
          setUnmatched(missed);
          return;
        }
        await new Promise((r) => setTimeout(r, res?.status === 429 ? 30_000 : 3_000));
      }
      setProgress({ done: i + 1, total: batches.length });
      setTotals({ ...sum });
      setUnmatched([...missed]);
    }
    setFinished(true);
  }

  const busy = !!progress && !finished;

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Import from" className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(SOURCES) as Source[]).map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={source === key}
            disabled={busy}
            onClick={() => reset(key)}
            className={cn("rounded-xl border p-4 text-left transition-colors", source === key ? "border-primary bg-primary/10" : "border-border bg-card hover:border-white/30")}
          >
            <p className="font-semibold">{SOURCES[key].name}</p>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">{SOURCES[source].how}</p>
        <input ref={input} type="file" accept=".zip,.csv" multiple className="sr-only" onChange={(e) => void read(e.target.files).finally(() => (e.target.value = ""))} />
        <Button className="mt-4" variant="outline" onClick={() => input.current?.click()} disabled={reading || busy}>
          {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />} Choose your {SOURCES[source].name} export
        </Button>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-red-400">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
      </div>

      {plan && !progress && (
        <div className="rise-in rounded-xl border border-border bg-card p-5">
          <p className="font-semibold">Found in your export</p>
          <ul className="mt-2 grid gap-1 text-sm text-white/85 sm:grid-cols-2">
            {plan.found.films > 0 && <li>{plan.found.films.toLocaleString()} watched films</li>}
            {plan.found.ratings > 0 && <li>{plan.found.ratings.toLocaleString()} ratings</li>}
            {plan.found.rewatches > 0 && <li>{plan.found.rewatches.toLocaleString()} rewatches</li>}
            {plan.found.episodes > 0 && (
              <li>
                {plan.found.episodes.toLocaleString()} episodes of {plan.found.series.toLocaleString()} series
              </li>
            )}
            {plan.found.watchlist > 0 && <li>{plan.found.watchlist.toLocaleString()} on your watchlist</li>}
          </ul>
          <details className="mt-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer">Files read</summary>
            <ul className="mt-1 space-y-0.5">
              {plan.files.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </details>
          <p className="mt-3 text-xs text-muted-foreground">Nothing already in {APP_NAME} is changed: ratings you&apos;ve given here stay, and imported watches don&apos;t go to your followers&apos; feeds.</p>
          <Button className="mt-4" onClick={run}>
            Import into {APP_NAME}
          </Button>
        </div>
      )}

      {progress && totals && (
        <div className="rise-in rounded-xl border border-border bg-card p-5" aria-live="polite">
          <div className="flex items-center gap-2 font-semibold">
            {finished ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <Loader2 className="h-5 w-5 animate-spin text-primary" />}
            {finished ? "Import finished" : "Importing…"}
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
          <p className="mt-3 text-sm text-white/85">
            {totals.films.toLocaleString()} films · {totals.episodes.toLocaleString()} episodes · {totals.watchlist.toLocaleString()} on your watchlist
            {totals.ratings > 0 && ` · ${totals.ratings.toLocaleString()} ratings`}
            {totals.rewatches > 0 && ` · ${totals.rewatches.toLocaleString()} rewatches`}
          </p>
          {unmatched.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-amber-300">{unmatched.length.toLocaleString()} couldn&apos;t be matched</summary>
              <ul className="mt-2 max-h-60 space-y-0.5 overflow-y-auto text-muted-foreground">
                {unmatched.map((u, i) => (
                  <li key={`${u}-${i}`}>{u}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">You can add these by hand from their pages.</p>
            </details>
          )}
          {finished && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/statistics">Your stats</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/watchlist?tab=watched">What you&apos;ve watched</Link>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
