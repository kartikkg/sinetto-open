import { rateLimit } from "@/lib/api/rate-limit";

/**
 * Password checks for sensitive account changes (changing the password,
 * deleting the account), counted per account, so someone holding a stolen
 * session can't guess the password through them.
 */
export function passwordAttemptAllowed(userId: string): boolean {
  return rateLimit(`account-password:${userId}`, 5, 15 * 60 * 1000).ok;
}
