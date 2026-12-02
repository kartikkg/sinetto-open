"use client";
import { APP_NAME } from "@/lib/brand";

import { useState } from "react";
import Link from "next/link";
import { Loader2, LogOut } from "lucide-react";
import { signOutFully } from "@/lib/sign-out";

export function SignOutForm() {
  const [pending, setPending] = useState(false);

  return (
    <div className="text-center">
      <h1 className="text-xl font-semibold">Sign out of {APP_NAME}?</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your lists and history stay saved in your account.</p>

      <div className="mt-6 flex flex-col gap-2">
        <button
          onClick={async () => {
            setPending(true);
            await signOutFully("/");
          }}
          disabled={pending}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-70"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
          Sign out
        </button>
        <Link href="/" className="inline-flex min-h-[44px] items-center justify-center rounded text-sm text-muted-foreground hover:text-white">
          Cancel
        </Link>
      </div>
    </div>
  );
}
