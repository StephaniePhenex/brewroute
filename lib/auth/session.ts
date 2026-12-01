// The signed-in Explorer as the database knows them (Issue #7, decisions 3
// and 5). `userId` is users.id (uuid), the value reviews.user_id holds, not
// the Clerk `user_…` id, so stamp utilities can compare the two directly.
// `role` comes from users.role via public.ensure_current_user, never from a
// token claim.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { Database } from "@/lib/supabase/database.types";
import type { ExplorerSession } from "@/lib/types/explore";

export type EnsuredUser = ExplorerSession;

export interface ExplorerSessionDeps {
  /** Clerk user id (`user_…`) from the verified session, or null. */
  getClerkUserId(): Promise<string | null>;
  /** Called only when the users row doesn't exist yet. */
  getDisplayName(): Promise<string>;
  /** `public.ensure_current_user`; null when no row exists and name is null. */
  ensureUser(displayName: string | null): Promise<EnsuredUser | null>;
}

export interface ClerkNameFields {
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
}

/** "First Last", else the username, else "Explorer". The DB cleans it too. */
export function displayNameFromClerkUser(user: ClerkNameFields | null): string {
  const full = [user?.firstName, user?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return full || user?.username?.trim() || "Explorer";
}

export function supabaseEnsureUser(
  client: Pick<SupabaseClient<Database>, "rpc">
): ExplorerSessionDeps["ensureUser"] {
  return async (displayName) => {
    const { data, error } = await client.rpc(
      "ensure_current_user",
      displayName === null ? {} : { p_display_name: displayName }
    );
    if (error) throw new DatabaseError(error.code, error.message);
    const row = data?.[0];
    return row
      ? { userId: row.id, displayName: row.display_name, role: row.role }
      : null;
  };
}

/**
 * Loads the caller's users row, creating it on first sign-in. Clerk's user
 * API is only called when the row is missing.
 */
export async function getExplorerSession(
  deps: ExplorerSessionDeps
): Promise<ExplorerSession | null> {
  if (!(await deps.getClerkUserId())) return null;
  const existing = await deps.ensureUser(null);
  if (existing) return existing;
  return deps.ensureUser(await deps.getDisplayName());
}
