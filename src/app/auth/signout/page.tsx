import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutForm } from "./signout-form";

export const metadata = { title: "Sign Out", robots: { index: false } };

/** Shown when someone opens the sign-out URL directly; the navbar signs out without it. */
export default function SignOutPage() {
  return (
    <AuthShell subtitle="Sign out">
      <SignOutForm />
    </AuthShell>
  );
}
