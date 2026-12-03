"use client";

import { useState } from "react";
import type { ArchiveEntry } from "@/components/archive/archive";

export interface ArchiveRowProps {
  entry: ArchiveEntry;
  /** Resolves to an error message, or null when handled. Own rows only. */
  onDelete?: (reviewId: string) => Promise<string | null>;
}

export function ArchiveRow({ entry, onDelete }: ArchiveRowProps) {
  const { review } = entry;
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!onDelete) return;
    setPending(true);
    setError(null);
    const message = await onDelete(review.id);
    // On success the row unmounts; only a failure needs state back.
    if (message) {
      setError(message);
      setPending(false);
      setConfirming(false);
    }
  }

  return (
    <li
      data-testid={`review-${review.id}`}
      className="flex flex-col gap-3 rounded-card border-2 border-ink bg-[#FCF8F1] p-4 shadow-hard"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="flex flex-wrap items-baseline gap-2 font-display text-xl font-bold text-burg">
          <span>{entry.cafeName}</span>
          {entry.retired && (
            <span className="rounded-full border border-ink bg-slate px-2 py-0.5 font-label text-[11px] font-semibold tracking-[0.08em] text-paper">
              (retired)
            </span>
          )}
        </h3>
        <p className="font-label text-xs font-semibold tracking-[0.12em] text-muted">
          {entry.seasonName} · {entry.date}
        </p>
      </div>

      <p className="font-serif text-lg italic leading-snug text-ink">
        {review.note}
      </p>

      {entry.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-1">
          {entry.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full border border-ink bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink"
            >
              {tag}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 font-label text-sm">
        <span className="font-semibold text-ink">{entry.author}</span>
        <span
          aria-label={`Coffee ${review.coffeeQuality}, ambiance ${review.ambiance}, workspace ${review.workspaceFriendliness}`}
          className="rounded-full border-2 border-ink bg-mustard px-3 py-0.5 font-mono text-xs font-bold text-ink"
        >
          C {review.coffeeQuality} · A {review.ambiance} · W{" "}
          {review.workspaceFriendliness}
        </span>
      </div>

      {entry.own && onDelete && (
        <div className="flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <span className="font-label text-sm text-ink">
                Delete this note?
              </span>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={pending}
                className="awa-btn bg-burg px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-pink"
              >
                Yes, delete
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={pending}
                className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg"
            >
              Delete
            </button>
          )}
          {error && (
            <p
              role="alert"
              className="font-label text-xs font-semibold text-burg"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
