import { APP_NAME } from "@/lib/brand";
import { Suspense } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { googleEnabled } from "@/lib/auth/google";
import { SignInForm } from "./signin-form";

export const metadata = { title: "Sign In" };

export default function SignInPage() {
  return (
    <AuthShell subtitle="Sign in to your account">
      <Suspense
        fallback={
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <SignInForm googleEnabled={googleEnabled()} />
      </Suspense>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to {APP_NAME}?{" "}
        <Link href="/auth/signup" className="font-medium text-white hover:underline">
          Sign up now
        </Link>
      </p>
    </AuthShell>
  );
}
