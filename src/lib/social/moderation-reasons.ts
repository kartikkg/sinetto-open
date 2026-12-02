/** Shared by the report form (browser) and the report API (server). */
export const REPORT_REASONS = {
  SPAM: "Spam or advertising",
  HARASSMENT: "Harassment or bullying",
  HATE: "Hate speech",
  SPOILERS: "Unmarked spoilers",
  INAPPROPRIATE: "Sexual, violent or otherwise inappropriate",
  IMPERSONATION: "Pretending to be someone else",
  OTHER: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_TARGETS = ["USER", "LIST", "REVIEW", "COMMENT", "POST", "CLUB"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
