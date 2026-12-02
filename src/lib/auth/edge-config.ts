import type { NextAuthConfig } from "next-auth";

/**
 * The part of the auth config that can run in the edge runtime. Middleware
 * imports only this; the database adapter and password hashing (node:crypto)
 * live in ./config and never enter the edge bundle.
 */
export const edgeAuthConfig = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/auth/signin",
    signOut: "/auth/signout",
    error: "/auth/error",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      // /watchlist is intentionally public: signed-out visitors get the
      // on-device list, signed-in ones get their synced list.
      const isProtected = [
        "/statistics", "/profile", "/settings", "/onboarding", "/messages",
      ].some((path) => nextUrl.pathname.startsWith(path));
      if (isProtected && !isLoggedIn) {
        // Remember where they were going; the sign-in form only follows
        // same-site paths (safeRedirectPath).
        const signIn = new URL("/auth/signin", nextUrl);
        signIn.searchParams.set("callbackUrl", `${nextUrl.pathname}${nextUrl.search}`);
        return Response.redirect(signIn);
      }
      return true;
    },
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.username = (user as { username?: string }).username;
        // This sign-in's own id, so signing out can end it for good (lib/auth/ended-sessions).
        token.sid = crypto.randomUUID();
      }
      // After the name is changed in Settings (the change is saved first).
      if (trigger === "update" && typeof session?.name === "string") {
        token.name = session.name.slice(0, 100);
      }
      // After joining the community or changing username. Only used for
      // links; every permission check reads the username from the database.
      if (trigger === "update" && typeof session?.username === "string") {
        token.username = session.username.slice(0, 30);
      }
      // After uploading or removing a profile photo.
      if (trigger === "update" && session && "image" in session) {
        const image = session.image;
        token.picture = typeof image === "string" && image.startsWith("/api/avatars/") ? image : null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
        (session.user as { username?: string }).username = token.username as string | undefined;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
