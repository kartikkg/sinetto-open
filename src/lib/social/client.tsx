"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast, ToastAction } from "@/components/ui/toaster";
import { APP_NAME } from "@/lib/brand";

export interface SocialResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  code?: string;
}

async function call<T>(url: string, method: string, body?: unknown): Promise<SocialResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
    return { ok: res.ok, status: res.status, data: res.ok ? data : null, error: data?.error, code: data?.code };
  } catch {
    return { ok: false, status: 0, data: null, error: `Couldn't reach ${APP_NAME}. Check your connection and try again.` };
  }
}

/**
 * Sends a social action and explains any refusal: sign in, pick a username
 * first, slow down, or whatever the server said. Resolves to the result so
 * callers can roll back optimistic changes.
 */
export function useSocialAction() {
  const router = useRouter();

  return useCallback(
    async <T,>(url: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<SocialResult<T>> => {
      const result = await call<T>(url, method, body);
      if (result.ok) return result;

      if (result.status === 401) {
        toast({
          title: "Sign in to join in",
          description: "Follow people, like lists and write reviews with a free account.",
          action: (
            <ToastAction altText="Sign in" onClick={() => router.push(`/auth/signin?callbackUrl=${encodeURIComponent(location.pathname)}`)}>
              Sign in
            </ToastAction>
          ),
        });
      } else if (result.code === "NO_USERNAME") {
        toast({
          title: "Choose a username first",
          description: "Your profile is private until you join the community.",
          action: (
            <ToastAction altText="Choose a username" onClick={() => router.push(`/join?next=${encodeURIComponent(location.pathname)}`)}>
              Join
            </ToastAction>
          ),
        });
      } else {
        toast({ title: result.error ?? "Something went wrong", variant: "destructive" });
      }
      return result;
    },
    [router]
  );
}
