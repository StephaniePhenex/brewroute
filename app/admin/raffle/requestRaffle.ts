// Raffle actions for the current request (Issue #12), used by the "use
// server" wrappers in ./actions.ts and the page. Identity is the Clerk
// session; the role is users.role from ensure_current_user, never Clerk's
// app_role claim. Reads and config edits use one lazily built user-scoped
// client (RLS). The service-role client is built only inside `finalize`,
// which raffleActions calls after the ADMIN check (ADR-4).
import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
} from "@/lib/auth/session";
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";
import {
  createRaffleActions,
  type RaffleActions,
} from "@/app/admin/raffle/raffleActions";
import {
  createSupabaseRaffleReader,
  createSupabaseRaffleWriter,
} from "@/app/admin/raffle/supabaseRaffleStore";

export function getRequestRaffleActions(): RaffleActions {
  let client: ServerSupabaseClient | undefined;
  const supabase = () => (client ??= createServerSupabaseClient());

  return createRaffleActions({
    isSignedIn: async () => (await auth()).userId !== null,
    getSession: () =>
      getExplorerSession({
        getClerkUserId: async () => (await auth()).userId,
        getDisplayName: async () =>
          displayNameFromClerkUser(await currentUser()),
        ensureUser: (name) => supabaseEnsureUser(supabase())(name),
      }),
    getReader: () => createSupabaseRaffleReader(supabase()),
    getWriter: () =>
      createSupabaseRaffleWriter(supabase(), createAdminSupabaseClient),
    now: () => new Date(),
  });
}
