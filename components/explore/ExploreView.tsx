"use client";

import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { createReviewAction } from "@/app/actions/reviews";
import type { CreatedReview } from "@/components/dossier/checkIn";
import { CafeDossierDrawer } from "@/components/explore/CafeDossierDrawer";
import { Masthead } from "@/components/explore/Masthead";
import { PassportGrid } from "@/components/explore/PassportGrid";
import { PavementStrip } from "@/components/explore/PavementStrip";
import { SeasonHeader } from "@/components/explore/SeasonHeader";
import { Streetscape } from "@/components/explore/Streetscape";
import type { ExploreStop } from "@/components/explore/types";
import { CityMapClient } from "@/components/map/CityMapClient";
import {
  averageRating,
  collectTags,
  liveCafes,
  matchesAllTags,
  raffleCafeIds,
  raffleProgress,
  raffleStatus,
  stampCounter,
  stampedCafeIds,
  stopLabel,
  toggleTag,
} from "@/lib/exploreUtils";
import type {
  ExploreData,
  ExplorerSession,
  Review,
  RouteOverlay,
} from "@/lib/types/explore";

export interface ExploreViewProps {
  data: ExploreData;
  session: ExplorerSession | null;
  routeOverlay?: RouteOverlay;
  /** `?cafe=<id>`: reopen this café's drawer after sign-in (AC 5.1). */
  initialCafeId?: string;
}

export function ExploreView({
  data,
  session: serverSession,
  routeOverlay,
  initialCafeId,
}: ExploreViewProps) {
  const { signOut } = useClerk();
  const router = useRouter();
  // AC 6.5: after Clerk signs out, treat that user as gone right away instead
  // of waiting for router.refresh() to bring back a null server session.
  const [signedOutUserId, setSignedOutUserId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const session =
    serverSession && serverSession.userId !== signedOutUserId
      ? serverSession
      : null;
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // Unknown or retired ids match no live stop, so no drawer opens.
  const [openId, setOpenId] = useState<string | null>(initialCafeId ?? null);
  // Check-ins saved this visit, shown before revalidatePath("/") refreshes
  // `data`; deduped by id once the server copy arrives.
  const [newReviews, setNewReviews] = useState<Review[]>([]);
  // AC 7.5: "Concierge route plotted" until dismissed; the route stays drawn.
  const [routeBannerOpen, setRouteBannerOpen] = useState(true);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());

  const reviews = useMemo(() => {
    const known = new Set(data.reviews.map((r) => r.id));
    return [...data.reviews, ...newReviews.filter((r) => !known.has(r.id))];
  }, [data.reviews, newReviews]);
  const live = useMemo(() => liveCafes(data.cafes), [data.cafes]);
  const tags = useMemo(() => collectTags(live), [live]);
  const stampedIds = useMemo(
    () =>
      stampedCafeIds(
        reviews,
        session,
        data.season.id,
        new Set(live.map((c) => c.id))
      ),
    [reviews, data.season.id, live, session]
  );

  const stops = useMemo<ExploreStop[]>(
    () =>
      live.map((cafe, index) => {
        const cafeReviews = reviews.filter((r) => r.cafeId === cafe.id);
        return {
          cafe,
          index,
          stop: stopLabel(index),
          stamped: stampedIds.has(cafe.id),
          visible: matchesAllTags(cafe, selectedTags),
          reviews: cafeReviews,
          rating: averageRating(cafeReviews),
        };
      }),
    [live, reviews, stampedIds, selectedTags]
  );

  // A concierge route (Issue 11) highlights its first stop until the user
  // hovers or opens another café.
  const highlightId =
    hoveredId ?? openId ?? routeOverlay?.highlightCafeId ?? null;
  const openStop = stops.find((s) => s.cafe.id === openId) ?? null;
  // Raffle progress uses the eligibility count (retired cafés included), not
  // the live stamp count shown in the header.
  const raffleCount = useMemo(
    () => raffleCafeIds(reviews, session, data.season.id).size,
    [reviews, data.season.id, session]
  );
  const progress = raffleProgress(raffleCount, data.season.minCheckins);

  const registerCard = useCallback(
    (cafeId: string, el: HTMLButtonElement | null) => {
      if (el) cardRefs.current.set(cafeId, el);
      else cardRefs.current.delete(cafeId);
    },
    []
  );

  const selectFromMap = useCallback((cafeId: string) => {
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    cardRefs.current.get(cafeId)?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
    });
    setOpenId(cafeId);
  }, []);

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

  const closeDrawer = useCallback(() => setOpenId(null), []);
  const addReview = useCallback(
    ({ review }: CreatedReview) => setNewReviews((r) => [...r, review]),
    []
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Masthead
        active="EXPLORE"
        counter={stampCounter(session, stampedIds.size, live.length)}
        onSignOut={session ? handleSignOut : undefined}
        isAdmin={session?.role === "ADMIN"}
        signingOut={signingOut}
        signOutError={signOutError}
      />
      <Streetscape
        stops={stops}
        highlightId={highlightId}
        onHover={setHoveredId}
        onOpen={setOpenId}
      />
      <PavementStrip />

      <main className="flex-1 bg-paper px-6 pb-20 pt-10 md:px-12">
        <SeasonHeader
          season={data.season}
          progress={progress}
          raffleStatus={raffleStatus(data.season, raffleCount, session)}
        />

        {routeOverlay && routeBannerOpen && (
          <div
            role="status"
            aria-label="Concierge route"
            className="mt-6 flex items-center justify-between gap-4 rounded-toast border-2 border-ink bg-pink px-4 py-3 shadow-hard"
          >
            <p className="font-label text-sm font-semibold tracking-[0.12em] text-burg">
              Concierge route plotted
              <span className="ml-2 font-mono text-xs font-normal text-ink">
                {routeOverlay.points.length}{" "}
                {routeOverlay.points.length === 1 ? "stop" : "stops"}
              </span>
            </p>
            <button
              type="button"
              aria-label="Dismiss concierge route banner"
              onClick={() => setRouteBannerOpen(false)}
              className="awa-btn flex h-8 w-8 items-center justify-center bg-paper font-label text-sm font-bold text-burg"
            >
              ✕
            </button>
          </div>
        )}

        <div className="mt-8 grid gap-[28px] lg:grid-cols-[45fr_55fr]">
          <div className="h-[420px] lg:sticky lg:top-6 lg:h-[min(640px,calc(100vh-3rem))]">
            <CityMapClient
              pins={stops.filter((s) => s.visible)}
              highlightId={highlightId}
              onHover={setHoveredId}
              onSelect={selectFromMap}
              tags={tags}
              selectedTags={selectedTags}
              onToggleTag={(tag) => setSelectedTags((t) => toggleTag(t, tag))}
              onClearTags={() => setSelectedTags([])}
              routeOverlay={routeOverlay}
            />
          </div>
          <PassportGrid
            stops={stops}
            highlightId={highlightId}
            registerCard={registerCard}
            onHover={setHoveredId}
            onOpen={setOpenId}
          />
        </div>
      </main>

      <footer aria-hidden="true" className="h-3 bg-burg" />

      {openStop && (
        <CafeDossierDrawer
          stop={openStop}
          onClose={closeDrawer}
          session={session}
          onSubmitReview={createReviewAction}
          onReviewCreated={addReview}
        />
      )}
    </div>
  );
}
