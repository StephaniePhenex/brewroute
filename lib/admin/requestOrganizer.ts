// Organizer actions for the current request (Issue #9), used by the
// "use server" wrappers in app/admin/actions. Identity is the Clerk session;
// the role is users.role from ensure_current_user (lib/auth/session.ts),
// never Clerk's app_role claim. One user-scoped Supabase client is built
// lazily, only after the sign-in and input checks, so RLS applies to every
// query. The service-role client is never used.
import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  createOrganizerActions,
  type OrganizerActions,
} from "@/lib/admin/organizer";
import { createSupabaseOrganizerStore } from "@/lib/admin/supabaseOrganizerStore";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";

export function getRequestOrganizerActions(): OrganizerActions {
  let client: ServerSupabaseClient | undefined;
  const supabase = () => (client ??= createServerSupabaseClient());

  return createOrganizerActions({
    isSignedIn: async () => (await auth()).userId !== null,
    getSession: () =>
      getExplorerSession({
        getClerkUserId: async () => (await auth()).userId,
        getDisplayName: async () =>
          displayNameFromClerkUser(await currentUser()),
        ensureUser: (name) => supabaseEnsureUser(supabase())(name),
      }),
    getStore: () => createSupabaseOrganizerStore(supabase()),
    now: () => new Date(),
  });
}
