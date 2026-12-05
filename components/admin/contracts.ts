// Organizer action contracts (Issue #9) the admin UI codes against until
// Partner A's app/admin/actions/{seasons,cafes}.ts land. Types only: the
// pages inject the real actions through `AdminActions`, so swapping these for
// the actions' own exported result types is a one-line import change.
//
// Like createReview, every action returns its HTTP status in the body
// instead of throwing or redirecting (docs/ARCHITECTURE.md §3).
import type { AdminSeason } from "@/lib/queries/admin";
import type { Cafe } from "@/lib/types/explore";

export type { AdminSeason };

export type SeasonField = "name" | "theme" | "minCheckins" | "winnerCount";
export type SeasonFieldErrors = Partial<Record<SeasonField, string>>;

/** Raw modal values; the action's Zod schema is the authority (AC 1.3, 1.4). */
export interface NewSeasonInput {
  name: string;
  theme: string;
  minCheckins: number;
  winnerCount: number;
}

export type CreateSeasonResult =
  | { status: 201; season: AdminSeason }
  | { status: 400; fieldErrors: SeasonFieldErrors; formError?: string }
  | { status: 403 | 500; formError: string };

export type SetActiveSeasonResult =
  | { status: 200; season: AdminSeason }
  | { status: 403 | 404 | 500; formError: string };

export type CafeField = "name" | "address" | "latitude" | "longitude" | "tags";
export type CafeFieldErrors = Partial<Record<CafeField, string>>;

export interface CafeInput {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  tags: string[];
}

/** `createCafe` answers 201, `updateCafe` 200 (AC 2.3). */
export type SaveCafeResult =
  | { status: 200 | 201; cafe: Cafe }
  | { status: 400; fieldErrors: CafeFieldErrors; formError?: string }
  | { status: 403 | 404 | 500; formError: string };

/** Remove sets `deleted_at`, Restore clears it; never a hard delete (ADR-3). */
export type CafeLifecycleResult =
  { status: 200; cafe: Cafe } | { status: 403 | 404 | 500; formError: string };

export interface AdminActions {
  createSeason(input: NewSeasonInput): Promise<CreateSeasonResult>;
  setActiveSeason(seasonId: string): Promise<SetActiveSeasonResult>;
  createCafe(seasonId: string, input: CafeInput): Promise<SaveCafeResult>;
  updateCafe(cafeId: string, input: CafeInput): Promise<SaveCafeResult>;
  softDeleteCafe(cafeId: string): Promise<CafeLifecycleResult>;
  restoreCafe(cafeId: string): Promise<CafeLifecycleResult>;
}

/** A toast's HTTP status block and message (Design §4). */
export interface ToastMessage {
  status: number;
  message: string;
}
