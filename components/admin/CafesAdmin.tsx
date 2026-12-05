"use client";

import type { AdminActions, AdminSeason } from "@/components/admin/contracts";
import type { Cafe } from "@/lib/types/explore";

export interface CafesAdminProps {
  /** Every season, DRAFT included, newest first. */
  seasons: AdminSeason[];
  /** From `?season=<id>` (lib/queries/admin managedSeasonId). */
  managedSeasonId: string | null;
  /** Every café in the managed season, retired ones included. */
  cafes: Cafe[];
  /** Defaults to PENDING_ADMIN_ACTIONS until Partner A's actions land. */
  actions?: AdminActions;
}

/** CAFÉS tab: season rows, new-season modal, map, café form and table. */
export function CafesAdmin(props: CafesAdminProps) {
  void props;
  return null;
}
