// Organizer season and café actions (Issue #9, AC 1.1–1.6, 2.2–2.8). The
// "use server" wrappers in app/admin/actions inject Clerk, the users row and
// a user-scoped Supabase store; this module holds the rules so they can be
// unit-tested. Like createReview, every action returns its HTTP status in the
// body (docs/ARCHITECTURE.md §3).
//
// Order per action: Clerk session (no query) → id and Zod checks (no query)
// → users.role must be ADMIN (via ensure_current_user, never a token claim)
// → SQL under RLS, which re-checks private.is_admin(). No service-role key.
import { DatabaseError } from "@/lib/reviews/createReview";
import type { AdminSeason } from "@/lib/queries/admin";
import {
  isGuid,
  parseCafeInput,
  type CafeFieldErrors,
  type CafeInput,
} from "@/lib/validations/cafe";
import {
  defaultPublicSeed,
  parseSeasonInput,
  type NewSeasonInput,
  type SeasonFieldErrors,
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
  { status: 200; cafe: Cafe } | { status: 403 | 404 | 500; formError: string };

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

export const ORGANIZER_MESSAGES = {
  forbidden: "Only organizers can do that.",
  seasonMissing: "That season doesn't exist.",
  cafeMissing: "That café doesn't exist.",
  retired: "Restore this café before editing it.",
  rejected: "Some values weren't accepted. Check the form and try again.",
  failed: "Something went wrong. Try again.",
} as const;

/** Concurrent creates can pick the same stop number (unique per season). */
const CREATE_CAFE_ATTEMPTS = 3;

type Forbidden = { status: 403; formError: string };
type Missing = { status: 404; formError: string };
type Failed = { status: 500; formError: string };
type Denied = Forbidden | Missing | Failed;
type Rejected = {
  status: 400;
  fieldErrors: Record<string, never>;
  formError: string;
};

const forbidden = (): Forbidden => ({
  status: 403,
  formError: ORGANIZER_MESSAGES.forbidden,
});
const missing = (formError: string): Missing => ({ status: 404, formError });

function codeOf(error: unknown): string | undefined {
  return error instanceof DatabaseError ? error.code : undefined;
}

export function createOrganizerActions(deps: OrganizerDeps): OrganizerActions {
  const log =
    deps.logError ??
    ((step: string, code: string | undefined) =>
      console.error(`[organizer] ${step} failed`, code));

  /** Maps a thrown error to a result; logs the step and code only (A09). */
  function fail(error: unknown, step: string, notFound: string): Denied;
  function fail(
    error: unknown,
    step: string,
    notFound: string,
    allowRejected: true
  ): Denied | Rejected;
  function fail(
    error: unknown,
    step: string,
    notFound: string,
    allowRejected = false
  ): Denied | Rejected {
    const code = codeOf(error);
    log(step, code);
    switch (code) {
      case "42501":
      case "PT403":
        return forbidden();
      case "PT404":
      case "23503":
        return missing(notFound);
      case "23514":
        if (allowRejected) {
          return {
            status: 400,
            fieldErrors: {},
            formError: ORGANIZER_MESSAGES.rejected,
          };
        }
    }
    return { status: 500, formError: ORGANIZER_MESSAGES.failed };
  }

  /** users.role from the database; a missing row is not an organizer. */
  async function isOrganizer(action: string): Promise<boolean> {
    const session = await deps.getSession();
    if (session?.role === "ADMIN") return true;
    log(`${action}.authorize`, "forbidden");
    return false;
  }

  async function createSeason(
    input: NewSeasonInput
  ): Promise<CreateSeasonResult> {
    if (!(await deps.isSignedIn())) return forbidden();
    const parsed = parseSeasonInput(input);
    if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };

    let step = "createSeason.session";
    try {
      if (!(await isOrganizer("createSeason"))) return forbidden();
      step = "createSeason.insert";
      const { name, theme, minCheckins, winnerCount } = parsed.data;
      const season = await deps.getStore().insertSeason({
        name,
        theme,
        min_checkins: minCheckins,
        winner_count: winnerCount,
        // Status is left to the column default (DRAFT, AC 1.5).
        public_seed: defaultPublicSeed(name, deps.now().getUTCFullYear()),
      });
      return { status: 201, season };
    } catch (error) {
      const result = fail(error, step, ORGANIZER_MESSAGES.seasonMissing, true);
      return result.status === 404
        ? { status: 500, formError: ORGANIZER_MESSAGES.failed }
        : result;
    }
  }

  async function setActiveSeason(
    seasonId: string
  ): Promise<SetActiveSeasonResult> {
    if (!(await deps.isSignedIn())) return forbidden();
    if (!isGuid(seasonId)) return missing(ORGANIZER_MESSAGES.seasonMissing);

    let step = "setActiveSeason.session";
    try {
      if (!(await isOrganizer("setActiveSeason"))) return forbidden();
      const store = deps.getStore();
      // ADR-2: the RPC archives the previous ACTIVE season and activates
      // this one in one transaction, serialised by an advisory lock.
      step = "setActiveSeason.activate";
      await store.activateSeason(seasonId);
      step = "setActiveSeason.read";
      const season = await store.getSeason(seasonId);
      return season
        ? { status: 200, season }
        : missing(ORGANIZER_MESSAGES.seasonMissing);
    } catch (error) {
      return fail(error, step, ORGANIZER_MESSAGES.seasonMissing);
    }
  }

  async function createCafe(
    seasonId: string,
    input: CafeInput
  ): Promise<SaveCafeResult> {
    if (!(await deps.isSignedIn())) return forbidden();
    if (!isGuid(seasonId)) return missing(ORGANIZER_MESSAGES.seasonMissing);
    const parsed = parseCafeInput(input);
    if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };

    let step = "createCafe.session";
    try {
      if (!(await isOrganizer("createCafe"))) return forbidden();
      const store = deps.getStore();
      step = "createCafe.season";
      if (!(await store.getSeason(seasonId))) {
        return missing(ORGANIZER_MESSAGES.seasonMissing);
      }

      for (let attempt = 1; ; attempt++) {
        step = "createCafe.order";
        const last = await store.maxSortOrder(seasonId);
        step = "createCafe.insert";
        try {
          const cafe = await store.insertCafe({
            ...parsed.data,
            season_id: seasonId,
            // Retired cafés keep their stop number, so count them too.
            sort_order: last === null ? 0 : last + 1,
          });
          return { status: 201, cafe };
        } catch (error) {
          if (codeOf(error) !== "23505" || attempt >= CREATE_CAFE_ATTEMPTS) {
            throw error;
          }
        }
      }
    } catch (error) {
      return fail(error, step, ORGANIZER_MESSAGES.seasonMissing, true);
    }
  }

  async function updateCafe(
    cafeId: string,
    input: CafeInput
  ): Promise<SaveCafeResult> {
    if (!(await deps.isSignedIn())) return forbidden();
    if (!isGuid(cafeId)) return missing(ORGANIZER_MESSAGES.cafeMissing);
    const parsed = parseCafeInput(input);
    if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };

    let step = "updateCafe.session";
    try {
      if (!(await isOrganizer("updateCafe"))) return forbidden();
      const store = deps.getStore();
      // Guarded on deleted_at is null, so it can't race a Remove.
      step = "updateCafe.update";
      const cafe = await store.updateLiveCafe(cafeId, parsed.data);
      if (cafe) return { status: 200, cafe };

      step = "updateCafe.read";
      const existing = await store.getCafe(cafeId);
      if (!existing) return missing(ORGANIZER_MESSAGES.cafeMissing);
      if (existing.deletedAt === null) {
        // Live but not updated: RLS skipped the write (e.g. the caller lost
        // ADMIN mid-request). Don't report success or "retired".
        log("updateCafe.update", "skipped");
        return forbidden();
      }
      return {
        status: 400,
        fieldErrors: {},
        formError: ORGANIZER_MESSAGES.retired,
      };
    } catch (error) {
      return fail(error, step, ORGANIZER_MESSAGES.cafeMissing, true);
    }
  }

  /**
   * Remove / Restore (ADR-3): only deleted_at changes, so reviews stay. Both
   * are idempotent: a café already in the target state is returned as is.
   */
  async function setRetired(
    action: "softDeleteCafe" | "restoreCafe",
    cafeId: string,
    deletedAt: () => string | null
  ): Promise<CafeLifecycleResult> {
    if (!(await deps.isSignedIn())) return forbidden();
    if (!isGuid(cafeId)) return missing(ORGANIZER_MESSAGES.cafeMissing);

    let step = `${action}.session`;
    try {
      if (!(await isOrganizer(action))) return forbidden();
      const store = deps.getStore();
      step = `${action}.update`;
      const changed = await store.setDeletedAt(cafeId, deletedAt());
      if (changed) return { status: 200, cafe: changed };

      step = `${action}.read`;
      const existing = await store.getCafe(cafeId);
      if (!existing) return missing(ORGANIZER_MESSAGES.cafeMissing);
      // Idempotent only if it is already in the requested state; otherwise
      // RLS skipped the write (e.g. ADMIN revoked mid-request).
      const wantRetired = action === "softDeleteCafe";
      if ((existing.deletedAt !== null) === wantRetired) {
        return { status: 200, cafe: existing };
      }
      log(`${action}.update`, "skipped");
      return forbidden();
    } catch (error) {
      return fail(error, step, ORGANIZER_MESSAGES.cafeMissing);
    }
  }

  return {
    createSeason,
    setActiveSeason,
    createCafe,
    updateCafe,
    softDeleteCafe: (cafeId) =>
      setRetired("softDeleteCafe", cafeId, () => deps.now().toISOString()),
    restoreCafe: (cafeId) => setRetired("restoreCafe", cafeId, () => null),
  };
}
