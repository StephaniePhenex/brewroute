// The signed-in Explorer for the current request (Server Components, e.g.
// app/page.tsx), replacing MOCK_EXPLORER. Returns users.id, the display name
// and users.role via ensure_current_user, creating the row on first sign-in
// (lib/auth/session.ts). Signed-out requests never build a Supabase client.
import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ExplorerSession } from "@/lib/types/explore";

export async function getRequestExplorerSession(): Promise<ExplorerSession | null> {
  const { userId } = await auth();
  if (!userId) return null;

  return getExplorerSession({
    getClerkUserId: async () => userId,
    getDisplayName: async () => displayNameFromClerkUser(await currentUser()),
    ensureUser: supabaseEnsureUser(createServerSupabaseClient()),
  });
}
