"use client";

import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { deleteReviewAction } from "@/app/stamp/actions";
import { ReviewArchive } from "@/components/archive/ReviewArchive";
import { Masthead } from "@/components/explore/Masthead";
import { PavementStrip } from "@/components/explore/PavementStrip";
import { Streetscape } from "@/components/explore/Streetscape";
import type { ExploreStop } from "@/components/explore/types";
import { buildPassport } from "@/components/stamp/passport";
import { StampBook } from "@/components/stamp/StampBook";
import { stampCounter } from "@/lib/exploreUtils";
import type { StampData } from "@/lib/queries/reviews";
import type { ExplorerSession } from "@/lib/types/explore";

export interface StampViewProps {
  data: StampData;
  session: ExplorerSession | null;
  /** Follows a 302 to sign-in; defaults to a full-page navigation. */
  onRedirect?: (location: string) => void;
}

function assignLocation(location: string) {
  window.location.assign(location);
}

export function StampView({
  data,
  session: serverSession,
  onRedirect = assignLocation,
}: StampViewProps) {
  const { signOut } = useClerk();
  const router = useRouter();
  // AC 6.5: as on EXPLORE, drop the user right away after Clerk signs out.
  const [signedOutUserId, setSignedOutUserId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const session =
    serverSession && serverSession.userId !== signedOutUserId
      ? serverSession
      : null;
  // Deleted this visit; hidden before revalidatePath brings fresh data.
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const reviews = useMemo(
    () => data.reviews.filter((r) => !deletedIds.has(r.id)),
    [data.reviews, deletedIds]
  );
  const source = useMemo(
    () => ({ seasons: data.seasons, cafes: data.cafes, reviews }),
    [data.seasons, data.cafes, reviews]
  );
  const passport = useMemo(
    () =>
      data.activeSeason
        ? buildPassport(data.activeSeason, data.cafes, reviews, session)
        : null,
    [data.activeSeason, data.cafes, reviews, session]
  );
  const stops = useMemo<ExploreStop[]>(
    () =>
      (passport?.stamps ?? []).map((s) => ({
        cafe: s.cafe,
        index: s.index,
        stop: s.stop,
        stamped: s.stamped,
        visible: true,
        reviews: reviews.filter((r) => r.cafeId === s.cafe.id),
        rating: s.rating,
      })),
    [passport, reviews]
  );

  const handleSignOut = useCallback(async () => {
    if (!serverSession) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
      setSignedOutUserId(serverSession.userId);
      router.refresh();
    } catch {
      setSignOutError("Couldn't sign out. Try again.");
    } finally {
      setSigningOut(false);
    }
  }, [router, serverSession, signOut]);

  const handleDeleted = useCallback(
    (reviewId: string) => {
      setDeletedIds((ids) => new Set(ids).add(reviewId));
      router.refresh();
    },
    [router]
  );

  // Storefronts lead back to EXPLORE with that café's dossier open.
  const openOnExplore = useCallback(
    (cafeId: string) => router.push(`/?cafe=${encodeURIComponent(cafeId)}`),
    [router]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Masthead
        active="STAMP"
        counter={passport?.counter ?? stampCounter(session, 0, 0)}
        onSignOut={session ? handleSignOut : undefined}
        isAdmin={session?.role === "ADMIN"}
        signingOut={signingOut}
        signOutError={signOutError}
      />
      {stops.length > 0 && (
        <Streetscape
          stops={stops}
          highlightId={hoveredId}
          onHover={setHoveredId}
          onOpen={openOnExplore}
        />
      )}
      <PavementStrip />

      <main className="flex flex-1 flex-col gap-16 bg-paper px-6 pb-20 pt-10 md:px-12">
        <StampBook season={data.activeSeason} passport={passport} />
        <ReviewArchive
          source={source}
          session={session}
          onDelete={deleteReviewAction}
          onDeleted={handleDeleted}
          onRedirect={onRedirect}
        />
      </main>

      <footer aria-hidden="true" className="h-3 bg-burg" />
    </div>
  );
}
