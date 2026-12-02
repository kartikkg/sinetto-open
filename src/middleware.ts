import NextAuth from "next-auth";
import { edgeAuthConfig } from "@/lib/auth/edge-config";

// Edge-safe config only — see lib/auth/edge-config.ts. Its `authorized`
// callback sends signed-out visitors of personal pages to sign in.
const { auth } = NextAuth(edgeAuthConfig);

export const middleware = auth;

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|images|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
