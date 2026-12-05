"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AdminMasthead } from "@/components/admin/AdminMasthead";
import { OrganizerPreviewDrawer } from "@/components/admin/OrganizerPreviewDrawer";
import { PavementStrip } from "@/components/explore/PavementStrip";
import { Streetscape } from "@/components/explore/Streetscape";
import type { ExploreStop } from "@/components/explore/types";
import { averageRating, liveCafes, stopLabel } from "@/lib/exploreUtils";
import type { ExploreData } from "@/lib/types/explore";

export interface AdminStreetscapeProps {
  /** The ACTIVE season with its live cafés and reviews. */
  data: ExploreData;
}

/** STREETSCAPE tab: every live café in full colour (AC 2.9, 2.10). */
export function AdminStreetscape({ data }: AdminStreetscapeProps) {
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // Organizers preview the finished street, so every stop is "stamped".
  const stops = useMemo<ExploreStop[]>(
    () =>
      liveCafes(data.cafes).map((cafe, index) => {
        const reviews = data.reviews.filter((r) => r.cafeId === cafe.id);
        return {
          cafe,
          index,
          stop: stopLabel(index),
          stamped: true,
          visible: true,
          reviews,
          rating: averageRating(reviews),
        };
      }),
    [data]
  );
  const open = stops.find((s) => s.cafe.id === openId) ?? null;

  return (
    <>
      <AdminMasthead active="STREETSCAPE" curatedStops={stops.length} />
      <Streetscape
        stops={stops}
        highlightId={highlightId}
        onHover={setHighlightId}
        onOpen={setOpenId}
      />
      <PavementStrip />
      <main className="bg-paper px-6 pb-20 pt-10 md:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-label text-xs font-bold tracking-[0.18em] text-burg">
              ACTIVE SEASON · FULL-COLOUR PREVIEW
            </p>
            <h2 className="font-display text-3xl font-bold text-burg">
              {data.season.name}
            </h2>
            {data.season.theme && (
              <p className="font-serif text-lg italic text-ink">
                {data.season.theme}
              </p>
            )}
          </div>
          <Link
            href="/admin/cafes"
            className="awa-btn bg-burg px-4 py-2 font-label text-sm font-semibold tracking-[0.12em] text-pink"
          >
            Manage this street
          </Link>
        </div>
      </main>
      <div className="h-3 bg-burg" />
      {open && (
        <OrganizerPreviewDrawer stop={open} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}
