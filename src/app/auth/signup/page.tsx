import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { googleEnabled } from "@/lib/auth/google";
import { SignUpForm } from "./signup-form";

export const metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <AuthShell subtitle="Create your free account">
      <SignUpForm googleEnabled={googleEnabled()} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/auth/signin" className="font-medium text-white hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
