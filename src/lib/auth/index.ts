import { cache } from "react";
import NextAuth from "next-auth";
import { authConfig } from "./config";

const nextAuth = NextAuth(authConfig);

export const { handlers, signIn, signOut } = nextAuth;

/**
 * The current request's session. Decrypting the session token costs real
 * CPU, and one signed-in Home render used to do it four times (the page,
 * Continue Watching, recommendations, upcoming episodes); within a render it
 * now happens once. Outside a render (route handlers) this is a plain call.
 */
export const auth = cache(() => nextAuth.auth());
