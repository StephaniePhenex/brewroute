"use client";

import type { AdminSeason } from "@/components/admin/contracts";

export interface SeasonRowsProps {
  seasons: AdminSeason[];
  /** The season the CAFÉS tab is editing (`?season=<id>`). */
  managedSeasonId: string | null;
  onSetActive: (seasonId: string) => void;
  onManage: (seasonId: string) => void;
  /** Disables Set active everywhere while an activation is in flight. */
  pendingSeasonId?: string | null;
}

export function SeasonRows(props: SeasonRowsProps) {
  void props;
  return null;
}
