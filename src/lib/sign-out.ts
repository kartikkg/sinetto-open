import { signOut } from "next-auth/react";
import { forgetDevice } from "@/components/pwa-register";

/**
 * Signs out, and makes sure it held. Sessions are signed cookies renewed on
 * every session check, so a check already on its way when the sign-out landed
 * can hand the browser a fresh session cookie back and leave the person
 * signed in. This confirms the session is gone, signing out again if not,
 * before leaving the page. `to` defaults to reloading the current page.
 */
export async function signOutFully(to?: string) {
  await forgetDevice();
  for (let attempt = 0; attempt < 3; attempt++) {
    await signOut({ redirect: false }).catch(() => {});
    const session = await fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null);
    if (!session?.user) break;
  }
  window.location.href = to ?? window.location.href;
}
