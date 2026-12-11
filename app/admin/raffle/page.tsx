// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

interface RafflePageProps {
  searchParams: Promise<{ season?: string | string[] }>;
}

/** /admin/raffle — RAFFLE: seed config, draw and audit (Issue #12). */
export default async function AdminRafflePage(_props: RafflePageProps) {
  return null;
}
