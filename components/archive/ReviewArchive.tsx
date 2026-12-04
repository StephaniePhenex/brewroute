"use client";

import { useId, useMemo, useState } from "react";
import type { DeleteReviewResult } from "@/app/stamp/deleteReview";
import { ArchiveRow } from "@/components/archive/ArchiveRow";
import {
  ALL_SEASONS,
  archiveEntries,
  seasonOptions,
  type ArchiveSource,
} from "@/components/archive/archive";
import type { ExplorerSession } from "@/lib/types/explore";

const FAILED = "Something went wrong. Please try again.";

export interface ReviewArchiveProps {
  source: ArchiveSource;
  session: ExplorerSession | null;
  onDelete: (input: { reviewId: string }) => Promise<DeleteReviewResult>;
  /** Called after a 200 so the passport can recompute (AC 6.3). */
  onDeleted: (reviewId: string) => void;
  /** Follows a 302 to sign-in (AC 6.4). */
  onRedirect: (location: string) => void;
}

export function ReviewArchive({
  source,
  session,
  onDelete,
  onDeleted,
  onRedirect,
}: ReviewArchiveProps) {
  const selectId = useId();
  const [seasonFilter, setSeasonFilter] = useState(ALL_SEASONS);
  const options = useMemo(() => seasonOptions(source.seasons), [source]);
  const entries = useMemo(
    () => archiveEntries(source, session, seasonFilter),
    [source, session, seasonFilter]
  );

  async function deleteOne(reviewId: string): Promise<string | null> {
    try {
      const result = await onDelete({ reviewId });
      if (result.status === 200) {
        onDeleted(reviewId);
        return null;
      }
      if (result.status === 302) {
        onRedirect(result.location);
        return null;
      }
      return result.formError;
    } catch {
      return FAILED;
    }
  }

  return (
    <section aria-labelledby="archive-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2
          id="archive-heading"
          className="font-display text-3xl font-bold text-burg"
        >
          Community review archive
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={selectId}
            className="font-label text-xs font-semibold tracking-[0.18em] text-muted"
          >
            Season
          </label>
          <select
            id={selectId}
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            className="awa-btn min-w-[240px] bg-paper px-4 py-2 font-label text-sm font-semibold text-ink"
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <p
            data-testid="archive-count"
            aria-live="polite"
            className="font-label text-sm font-bold tracking-[0.12em] text-ink"
          >
            {entries.length} {entries.length === 1 ? "result" : "results"}
          </p>
        </div>
      </div>

      {entries.length > 0 ? (
        <ol className="grid gap-4 md:grid-cols-2">
          {entries.map((entry) => (
            <ArchiveRow
              key={entry.review.id}
              entry={entry}
              onDelete={entry.own ? deleteOne : undefined}
            />
          ))}
        </ol>
      ) : (
        <p className="font-serif text-lg italic text-muted">
          No tasting notes for this season yet.
        </p>
      )}
    </section>
  );
}
