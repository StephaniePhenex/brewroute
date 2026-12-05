// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

interface CafesPageProps {
  searchParams: Promise<{ season?: string | string[] }>;
}

/** /admin/cafes — CAFÉS: the managed season (`?season=<id>`) and its cafés. */
export default async function AdminCafesPage({ searchParams }: CafesPageProps) {
  void searchParams;
  return null;
}
