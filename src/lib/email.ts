/**
 * Transactional email (password resets) through Resend's HTTP API.
 *
 * Needs RESEND_API_KEY and EMAIL_FROM (an address on a domain verified with
 * Resend). Without them, in development or when EMAIL_LOG_ONLY=1, messages
 * are printed to the server log instead, so the flow can be tried locally.
 */
export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email sending is not configured");
    this.name = "EmailNotConfiguredError";
  }
}

interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function logOnly() {
  return process.env.EMAIL_LOG_ONLY === "1" || process.env.NODE_ENV === "development";
}

/** True when emails will actually be delivered, or deliberately logged for testing. */
export function emailAvailable(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM) || logOnly();
}

export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!key || !from) {
    if (!logOnly()) throw new EmailNotConfiguredError();
    console.info(`[email] To: ${email.to}\n[email] Subject: ${email.subject}\n${email.text}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email.to], subject: email.subject, text: email.text, html: email.html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Resend rejected the email: ${res.status} ${await res.text().catch(() => "")}`);
  }
}

/** Minimal escaping for values placed into email HTML. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
