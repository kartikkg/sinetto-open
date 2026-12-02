import { NextResponse } from "next/server";
import { loadListWithAccess, type ListWithAccess } from "./access";
import type { Viewer } from "./viewer";

type Need = "view" | "edit" | "own";

type Result = { error: NextResponse; found?: never } | { error?: never; found: ListWithAccess };

/**
 * Loads a list for an API action and checks the viewer may do it. Lists the
 * viewer can't see are a 404, not a 403, so private lists can't be probed.
 */
export async function listForAction(listId: string, viewer: Viewer | null, need: Need): Promise<Result> {
  const found = await loadListWithAccess(listId, viewer);
  if (!found || !found.access.view) return { error: NextResponse.json({ error: "List not found" }, { status: 404 }) };
  const allowed = need === "view" || (need === "edit" ? found.access.edit : found.access.own);
  if (!allowed) {
    const message = need === "own" ? "Only the list's owner can do that" : "You can't edit this list";
    return { error: NextResponse.json({ error: message }, { status: 403 }) };
  }
  return { found };
}
