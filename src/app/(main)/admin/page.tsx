import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { REPORT_REASONS, reportedContent, type ReportReason, type ReportTarget } from "@/lib/social/moderation";
import { timeAgo } from "@/lib/social/format";
import { getViewer } from "@/lib/social/viewer";
import { ModerationActions, RestoreUserButton } from "@/components/social/moderation-actions";
import { EmptyState } from "@/components/social/cards";

export const metadata = { title: "Moderation", robots: { index: false } };

/** Open reports, grouped by what was reported, and suspended accounts. Moderators (ADMIN_EMAILS) only. */
export default async function AdminPage() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) notFound();

  const [open, suspended] = await Promise.all([
    prisma.report.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 200 }),
    prisma.user.findMany({ where: { suspendedAt: { not: null } }, orderBy: { suspendedAt: "desc" }, take: 100, select: { id: true, name: true, username: true, email: true, suspendedAt: true } }),
  ]);

  const groups = new Map<string, typeof open>();
  for (const r of open) {
    const key = `${r.targetType}:${r.targetId}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const cases = await Promise.all(
    [...groups.values()].map(async (reports) => ({
      reports,
      content: await reportedContent(reports[0].targetType as ReportTarget, reports[0].targetId),
    }))
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex items-center gap-3">
        <ShieldAlert className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">Moderation</h1>
        <span className="ml-auto text-sm text-muted-foreground">{cases.length} open</span>
      </div>

      {cases.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="No open reports" />
      ) : (
        <ul className="space-y-4">
          {cases.map(({ reports, content }) => {
            const first = reports[0];
            return (
              <li key={first.id} className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {first.targetType} · reported {reports.length}× · first {timeAgo(first.createdAt)}
                </p>
                {content ? (
                  <>
                    <p className="mt-1 font-semibold">
                      {content.href ? (
                        <Link href={content.href} className="hover:underline" target="_blank">
                          {content.title}
                        </Link>
                      ) : (
                        content.title
                      )}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        by {content.author.username ? `@${content.author.username}` : content.author.name}
                        {content.author.suspendedAt && " (suspended)"}
                      </span>
                    </p>
                    {content.text && <p className="mt-2 line-clamp-6 whitespace-pre-line break-words rounded bg-black/30 p-3 text-sm text-white/85">{content.text}</p>}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">Already deleted.</p>
                )}
                <ul className="mt-3 space-y-1 text-sm">
                  {reports.map((r) => (
                    <li key={r.id} className="text-muted-foreground">
                      <span className="text-white">{REPORT_REASONS[r.reason as ReportReason] ?? r.reason}</span>
                      {r.details && <> · “{r.details}”</>}
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  <ModerationActions reportId={first.id} targetType={first.targetType} exists={!!content} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mb-4 mt-12 text-xl font-semibold">Suspended accounts</h2>
      {suspended.length === 0 ? (
        <p className="text-sm text-muted-foreground">None.</p>
      ) : (
        <ul className="space-y-2">
          {suspended.map((u) => (
            <li key={u.id} className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
              <span className="flex-1">
                {u.username ? `@${u.username}` : u.name} <span className="text-muted-foreground">· {u.email} · {u.suspendedAt && timeAgo(u.suspendedAt)}</span>
              </span>
              <RestoreUserButton userId={u.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
