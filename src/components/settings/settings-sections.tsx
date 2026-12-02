"use client";
import { APP_NAME } from "@/lib/brand";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { signOutFully } from "@/lib/sign-out";
import { cn } from "@/lib/utils";

async function send(url: string, method: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return res.ok ? { ok: true } : { ok: false, error: data.error ?? "Something went wrong. Please try again." };
  } catch {
    return { ok: false, error: `Couldn't reach ${APP_NAME}. Check your connection and try again.` };
  }
}

export function Section({ id, title, description, children }: { id?: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-border bg-card p-6">
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-sm text-red-400">
      {children}
    </p>
  );
}

function PasswordInput({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} className="pr-12" required />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted-foreground can-hover:hover:text-foreground"
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function AccountForm({ name: savedName, email }: { name: string; email: string }) {
  const { update } = useSession();
  const [name, setName] = useState(savedName);
  const [saved, setSaved] = useState(savedName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const result = await send("/api/user/account", "PATCH", { name });
    setSaving(false);
    if (!result.ok) return setError(result.error!);
    setSaved(name.trim());
    await update({ name: name.trim() });
    toast({ title: "Name updated" });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="name" className="text-sm font-medium">
          Name
        </label>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" required />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Email</p>
        <p className="text-sm text-muted-foreground">{email}</p>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" disabled={saving || name.trim() === saved || !name.trim()}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        Save name
      </Button>
    </form>
  );
}

export function PasswordForm({ hasPassword, hasGoogle }: { hasPassword: boolean; hasGoogle: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!hasPassword) {
    return (
      <p className="text-sm text-muted-foreground">
        {hasGoogle ? "You sign in with Google. " : ""}To also sign in with a password, set one with{" "}
        <Link href="/auth/forgot-password" className="text-white underline underline-offset-2">
          Forgot password
        </Link>
        : we&apos;ll email you a link.
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const result = await send("/api/user/account/password", "POST", { currentPassword: current, newPassword: next });
    setSaving(false);
    if (!result.ok) return setError(result.error!);
    setCurrent("");
    setNext("");
    toast({ title: "Password changed" });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="current-password" className="text-sm font-medium">
          Current password
        </label>
        <PasswordInput id="current-password" value={current} onChange={setCurrent} autoComplete="current-password" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="new-password" className="text-sm font-medium">
          New password
        </label>
        <PasswordInput id="new-password" value={next} onChange={setNext} autoComplete="new-password" />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" disabled={saving || !current || next.length < 8}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        Change password
      </Button>
    </form>
  );
}

export function NotificationSettings({
  types,
}: {
  types: Array<{ type: string; label: string; description: string; enabled: boolean }>;
}) {
  const [state, setState] = useState(() => Object.fromEntries(types.map((t) => [t.type, t.enabled])));

  async function toggle(type: string) {
    const enabled = !state[type];
    setState((s) => ({ ...s, [type]: enabled }));
    const result = await send("/api/user/notifications/preferences", "POST", { type, enabled });
    if (!result.ok) {
      setState((s) => ({ ...s, [type]: !enabled }));
      toast({ title: "Couldn't save that change", description: result.error, variant: "destructive" });
    }
  }

  return (
    <ul className="divide-y divide-border">
      {types.map((t) => (
        <li key={t.type} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <div>
            <p id={`pref-${t.type}`} className="text-sm font-medium">
              {t.label}
            </p>
            <p className="text-sm text-muted-foreground">{t.description}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state[t.type]}
            aria-labelledby={`pref-${t.type}`}
            onClick={() => toggle(t.type)}
            className={cn(
              "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
              state[t.type] ? "bg-primary" : "bg-white/20"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                state[t.type] ? "translate-x-[22px]" : "translate-x-0.5"
              )}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DeleteAccount({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const matches = confirmEmail.trim().toLowerCase() === email.toLowerCase();

  async function onDelete(e: React.FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setError("");
    const result = await send("/api/user/account", "DELETE", { confirmEmail, password: hasPassword ? password : undefined });
    if (!result.ok) {
      setDeleting(false);
      return setError(result.error!);
    }
    await signOutFully("/");
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Permanently deletes your account and everything in it: what you&apos;ve tracked and rated, your lists,
        reviews, comments, likes and follows. This can&apos;t be undone.
      </p>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (deleting) return;
          setOpen(next);
          if (!next) {
            setConfirmEmail("");
            setPassword("");
            setError("");
          }
        }}
      >
        <DialogTrigger asChild>
          <Button variant="destructive">Delete account</Button>
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={onDelete} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>
                Everything you&apos;ve tracked on {APP_NAME} will be deleted for good. To confirm, type your email
                {hasPassword ? " and enter your password" : ""}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <label htmlFor="confirm-email" className="text-sm font-medium">
                Email <span className="font-normal text-muted-foreground">({email})</span>
              </label>
              <Input id="confirm-email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="off" required />
            </div>
            {hasPassword && (
              <div className="space-y-1.5">
                <label htmlFor="delete-password" className="text-sm font-medium">
                  Password
                </label>
                <PasswordInput id="delete-password" value={password} onChange={setPassword} autoComplete="current-password" />
              </div>
            )}
            {error && <ErrorText>{error}</ErrorText>}
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={deleting || !matches || (hasPassword && !password)}>
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete my account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
