"use client";

import { stopLabel } from "@/lib/exploreUtils";
import type { Cafe } from "@/lib/types/explore";

export interface CafeTableProps {
  /** Every café in the managed season, retired ones included. */
  cafes: Cafe[];
  selectedCafeId: string | null;
  onSelect: (cafeId: string) => void;
  /** Soft delete: sets `deleted_at` (AC 2.5). */
  onRemove: (cafeId: string) => void;
  /** Clears `deleted_at` (AC 2.7). */
  onRestore: (cafeId: string) => void;
  /** The café whose Remove / Restore is in flight. */
  pendingCafeId?: string | null;
}

const BTN =
  "awa-btn px-3 py-1 font-label text-xs font-semibold tracking-[0.08em]";

export function CafeTable({
  cafes,
  selectedCafeId,
  onSelect,
  onRemove,
  onRestore,
  pendingCafeId = null,
}: CafeTableProps) {
  if (cafes.length === 0) {
    return (
      <p className="rounded-card border-2 border-dashed border-lockedLine bg-lockedBg px-4 py-6 text-center text-lockedInk">
        No cafés yet. Click the map to place the first stop.
      </p>
    );
  }

  // Stop labels follow the live order only, as on EXPLORE (AC 2.8).
  const rows = [...cafes].sort((a, b) => a.sortOrder - b.sortOrder);
  const liveIds = rows.filter((c) => c.deletedAt === null).map((c) => c.id);

  return (
    <div className="overflow-x-auto rounded-card border-2 border-ink bg-paper shadow-hard">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-pink font-label text-xs tracking-[0.14em] text-burg">
          <tr>
            <th className="px-3 py-2">STOP</th>
            <th className="px-3 py-2">CAFÉ</th>
            <th className="px-3 py-2">TAGS</th>
            <th className="px-3 py-2">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((cafe) => {
            const retired = cafe.deletedAt !== null;
            const selected = cafe.id === selectedCafeId;
            const pending = cafe.id === pendingCafeId;
            return (
              <tr
                key={cafe.id}
                data-testid={`cafe-row-${cafe.id}`}
                aria-selected={selected}
                className={`border-t-2 border-ink ${
                  selected
                    ? "bg-[#F8D2DB]"
                    : retired
                      ? "bg-lockedBg text-lockedInk"
                      : ""
                }`}
              >
                <td className="px-3 py-2 font-mono font-bold">
                  {retired ? "—" : stopLabel(liveIds.indexOf(cafe.id))}
                </td>
                <td className="px-3 py-2">
                  <span className="block font-semibold">{cafe.name}</span>
                  <span className="block text-xs text-muted">
                    {retired ? "Retired" : cafe.address}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs">{cafe.tags.join(" · ")}</td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-2">
                    {retired ? (
                      <button
                        type="button"
                        aria-label={`Restore ${cafe.name}`}
                        disabled={pending}
                        onClick={() => onRestore(cafe.id)}
                        className={`${BTN} bg-sage text-ink`}
                      >
                        Restore
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label={`Edit ${cafe.name}`}
                          onClick={() => onSelect(cafe.id)}
                          className={`${BTN} bg-paper text-ink`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${cafe.name}`}
                          disabled={pending}
                          onClick={() => onRemove(cafe.id)}
                          className={`${BTN} bg-burg text-pink`}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
