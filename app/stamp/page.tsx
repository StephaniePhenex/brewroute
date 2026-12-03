import { StampView } from "@/components/stamp/StampView";
import { getRequestExplorerSession } from "@/lib/auth/requestSession";
import { getStampData } from "@/lib/queries/reviews";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Per-request: stamps and "(you)" depend on the Clerk session.
export const dynamic = "force-dynamic";

// Middleware already 302s signed-out visitors to sign-in (AC 5.1); the view
// still handles a null session (e.g. a users row that couldn't be created).
export default async function StampPage() {
  const [data, session] = await Promise.all([
    getStampData(createServerSupabaseClient()),
    getRequestExplorerSession(),
  ]);
  return <StampView data={data} session={session} />;
}
