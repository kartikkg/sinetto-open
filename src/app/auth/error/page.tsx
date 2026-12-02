import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Sign-in problem", robots: { index: false } };

/**
 * Where Auth.js sends people when signing in fails outside the form itself —
 * an expired or tampered sign-in link, a refused Google sign-in, or a server
 * misconfiguration. Error codes are shown in plain words; unknown ones get
 * the generic message.
 */
const MESSAGES: Record<string, { title: string; body: string }> = {
  AccessDenied: {
    title: "Access denied",
    body: "You don't have permission to sign in with that account.",
  },
  Verification: {
    title: "That link has expired",
    body: "Sign-in links can only be used once and expire after a while. Request a new one and try again.",
  },
  OAuthAccountNotLinked: {
    title: "Use your original sign-in method",
    body: "This email is already registered with a different sign-in method. Sign in the way you did before.",
  },
  Configuration: {
    title: "We couldn't sign you in",
    body: "Something went wrong on our side. Please try again in a few minutes.",
  },
};

const FALLBACK = {
  title: "We couldn't sign you in",
  body: "The sign-in attempt didn't go through. This can happen if the page was open for a long time — please try again.",
};

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = (error && MESSAGES[error]) || FALLBACK;

  return (
    <AuthShell subtitle="Signing in">
      <div className="text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-4 text-xl font-semibold">{message.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{message.body}</p>
        <Link
          href="/auth/signin"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
