"use client";

import type { AdminSeason } from "@/lib/queries/admin";
import type {
  RaffleActions,
  RaffleDashboard as Dashboard,
} from "@/app/admin/raffle/raffleActions";

/** The Server Actions the desk calls; each re-checks ADMIN on the server. */
export type RaffleDeskActions = Pick<
  RaffleActions,
  "previewRaffle" | "runRaffle" | "verifyRaffle" | "updateRaffleConfig"
>;

export interface RaffleDashboardProps {
  seasons: AdminSeason[];
  dashboard: Dashboard | null;
  actions: RaffleDeskActions;
}

export function RaffleDashboard(_props: RaffleDashboardProps) {
  return null;
}
