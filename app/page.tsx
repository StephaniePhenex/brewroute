import { ExploreView } from "@/components/explore/ExploreView";
import { MOCK_EXPLORE_DATA, MOCK_EXPLORER } from "@/lib/mocks/explore";

interface ExplorePageProps {
  searchParams: Promise<{ demo?: string | string[]; cafe?: string | string[] }>;
}

// Sprint 1 renders entirely from mocks. `?demo=signed-out` previews the
// signed-out state until Auth.js / Clerk lands (Issue 2).
export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const { demo, cafe } = await searchParams;
  const session = demo === "signed-out" ? null : MOCK_EXPLORER;
  // `?cafe=<id>` is where sign-in returns a check-in (AC 5.1).
  return (
    <ExploreView
      data={MOCK_EXPLORE_DATA}
      session={session}
      initialCafeId={typeof cafe === "string" ? cafe : undefined}
    />
  );
}
