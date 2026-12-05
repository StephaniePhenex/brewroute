// Organizer season and café actions (Issue #9). Stub for the RED commit.
import type { AdminSeason } from "@/lib/queries/admin";
import type { CafeFieldErrors, CafeInput } from "@/lib/validations/cafe";
import type {
  NewSeasonInput,
  SeasonFieldErrors,
} from "@/lib/validations/season";
import type { Cafe, ExplorerSession } from "@/lib/types/explore";

export type CreateSeasonResult =
  | { status: 201; season: AdminSeason }
  | { status: 400; fieldErrors: SeasonFieldErrors; formError?: string }
  | { status: 403 | 500; formError: string };

export type SetActiveSeasonResult =
  | { status: 200; season: AdminSeason }
  | { status: 403 | 404 | 500; formError: string };

/** `createCafe` answers 201, `updateCafe` 200 (AC 2.3). */
export type SaveCafeResult =
  | { status: 200 | 201; cafe: Cafe }
  | { status: 400; fieldErrors: CafeFieldErrors; formError?: string }
  | { status: 403 | 404 | 500; formError: string };

/** Remove sets `deleted_at`, Restore clears it; never a hard delete (ADR-3). */
export type CafeLifecycleResult =
  | { status: 200; cafe: Cafe }
  | { status: 403 | 404 | 500; formError: string };

export interface OrganizerActions {
  createSeason(input: NewSeasonInput): Promise<CreateSeasonResult>;
  setActiveSeason(seasonId: string): Promise<SetActiveSeasonResult>;
  createCafe(seasonId: string, input: CafeInput): Promise<SaveCafeResult>;
  updateCafe(cafeId: string, input: CafeInput): Promise<SaveCafeResult>;
  softDeleteCafe(cafeId: string): Promise<CafeLifecycleResult>;
  restoreCafe(cafeId: string): Promise<CafeLifecycleResult>;
}

export interface NewSeasonRow {
  name: string;
  theme: string;
  min_checkins: number;
  winner_count: number;
  public_seed: string;
}

export interface CafeFieldsRow {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  tags: string[];
}

export interface NewCafeRow extends CafeFieldsRow {
  season_id: string;
  sort_order: number;
}

/** Every method throws DatabaseError on a database error. */
export interface OrganizerStore {
  insertSeason(row: NewSeasonRow): Promise<AdminSeason>;
  getSeason(seasonId: string): Promise<AdminSeason | null>;
  /** public.activate_season: the only path that changes seasons.status. */
  activateSeason(seasonId: string): Promise<void>;
  /** Highest sort_order in the season, retired cafés included; null if none. */
  maxSortOrder(seasonId: string): Promise<number | null>;
  insertCafe(row: NewCafeRow): Promise<Cafe>;
  /** Updates a live café only; null when missing or retired. */
  updateLiveCafe(cafeId: string, fields: CafeFieldsRow): Promise<Cafe | null>;
  /**
   * Sets deleted_at (a timestamp) only on a live café, or clears it (null)
   * only on a retired one; null when nothing changed.
   */
  setDeletedAt(cafeId: string, deletedAt: string | null): Promise<Cafe | null>;
  getCafe(cafeId: string): Promise<Cafe | null>;
}

export interface OrganizerDeps {
  /** Clerk session check only; no database work. */
  isSignedIn(): Promise<boolean>;
  /** users row via ensure_current_user; role is users.role. */
  getSession(): Promise<ExplorerSession | null>;
  /** Built lazily, after the sign-in and input checks. */
  getStore(): OrganizerStore;
  now(): Date;
  /** Receives the step name and database error code only (A09). */
  logError?(step: string, code: string | undefined): void;
}

export function createOrganizerActions(_deps: OrganizerDeps): OrganizerActions {
  throw new Error("Not implemented");
}
