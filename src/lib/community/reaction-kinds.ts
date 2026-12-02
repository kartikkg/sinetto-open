import { z } from "zod";

/** The one-tap reactions to a film or an episode: one per person, changeable. */
export const REACTIONS = [
  { kind: "loved", emoji: "😍", label: "Loved it" },
  { kind: "mindblown", emoji: "🤯", label: "Mind-blown" },
  { kind: "cried", emoji: "😭", label: "Cried" },
  { kind: "laughed", emoji: "😂", label: "Laughed" },
  { kind: "scared", emoji: "😱", label: "Scared" },
  { kind: "meh", emoji: "😐", label: "Meh" },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]["kind"];

export const reactionKindSchema = z.enum(REACTIONS.map((r) => r.kind) as [ReactionKind, ...ReactionKind[]]);

const tmdbId = z.string().regex(/^[1-9]\d{0,9}$/);

/** What's reacted to: a film, or one episode of a series (TMDB ids). */
export const reactionRefSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("movie"), id: tmdbId }),
  z.object({ kind: z.literal("episode"), id: tmdbId, season: z.number().int().min(0).max(500), episode: z.number().int().min(1).max(5000) }),
]);

export type ReactionRef = z.infer<typeof reactionRefSchema>;

export interface ReactionSummary {
  counts: Partial<Record<ReactionKind, number>>;
  total: number;
  mine: ReactionKind | null;
}
