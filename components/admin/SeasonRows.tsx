"use client";

import type { AdminSeason } from "@/components/admin/contracts";
import { SeasonBadge } from "@/components/admin/SeasonBadge";

export interface SeasonRowsProps {
  seasons: AdminSeason[];
  /** The season the CAFÉS tab is editing (`?season=<id>`). */
  managedSeasonId: string | null;
  onSetActive: (seasonId: string) => void;
  onManage: (seasonId: string) => void;
  /** Disables Set active everywhere while an activation is in flight. */
  pendingSeasonId?: string | null;
}

export function SeasonRows({
  seasons,
  managedSeasonId,
  onSetActive,
  onManage,
  pendingSeasonId = null,
}: SeasonRowsProps) {
  if (seasons.length === 0) {
    return (
      <p className="rounded-card border-2 border-dashed border-lockedLine bg-lockedBg px-4 py-6 text-center text-lockedInk">
        No seasons yet. Start one with + New seasonal theme.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {seasons.map((season) => {
        const managed = season.id === managedSeasonId;
        return (
          <li
            key={season.id}
            data-testid={`season-row-${season.id}`}
            aria-current={managed ? "true" : undefined}
            className={`flex flex-wrap items-center gap-3 rounded-card border-2 border-ink px-4 py-3 ${
              managed ? "bg-pink shadow-hard" : "bg-paper"
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold text-burg">
                {season.name}
              </p>
              {season.theme && (
                <p className="truncate font-serif text-sm italic text-muted">
                  {season.theme}
                </p>
              )}
            </div>
            <SeasonBadge status={season.status} />
            <button
              type="button"
              onClick={() => onSetActive(season.id)}
              disabled={season.status === "ACTIVE" || pendingSeasonId !== null}
              className="awa-btn bg-mustard px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-ink"
            >
              Set active
            </button>
            <button
              type="button"
              onClick={() => onManage(season.id)}
              disabled={managed}
              className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg"
            >
              Manage
            </button>
          </li>
        );
      })}
    </ul>
  );
}
