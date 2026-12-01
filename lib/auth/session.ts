// RED stub (Issue #7): signatures only; implemented in the next commit.
import type { SupabaseClient } from "@supabase/supabase-js";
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

export function displayNameFromClerkUser(
  _user: ClerkNameFields | null
): string {
  throw new Error("not implemented");
}

export function supabaseEnsureUser(
  _client: Pick<SupabaseClient<Database>, "rpc">
): ExplorerSessionDeps["ensureUser"] {
  throw new Error("not implemented");
}

export async function getExplorerSession(
  _deps: ExplorerSessionDeps
): Promise<ExplorerSession | null> {
  throw new Error("not implemented");
}
