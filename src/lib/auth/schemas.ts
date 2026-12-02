import { z } from "zod";

/** Emails are compared and stored trimmed and lower-case. */
export const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** The same rule wherever a password is chosen: sign-up, reset and change. */
export const newPasswordSchema = z.string().min(8, "Use at least 8 characters").max(100, "Use at most 100 characters");

export const nameSchema = z.string().trim().min(1, "Enter a name").max(100, "Use at most 100 characters");
