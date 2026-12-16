// Organizer raffle actions (Issue #12, AC 1.1, 3.2–3.8). The "use server"
// wrappers in ./actions.ts inject Clerk, the users row and the stores; this
// module holds the rules so they can be unit-tested. Each action returns its
// HTTP status in the body (docs/ARCHITECTURE.md §3).
//
// Order: Clerk session (no query) → id and Zod checks (no query) → users.role
// must be ADMIN (ensure_current_user, never a token claim) → reads with the
// user-scoped client (RLS) → the one raffle write.
import { drawWinners, verifyDraw } from "@/lib/raffleEngine";
import { DatabaseError } from "@/lib/reviews/createReview";
import type { ExplorerSession } from "@/lib/types/explore";
import { isGuid } from "@/lib/validations/cafe";
import {
  parseRaffleConfig,
  type RaffleConfigFieldErrors,
  type RaffleConfigInput,
} from "@/app/admin/raffle/config";
import {
  buildParticipants,
  drawNotice,
  eligiblePool,
  ticketsFor,
  type Participant,
  type RaffleSeason,
  type ReviewRow,
  type Ticket,
} from "@/app/admin/raffle/raffle";

/** A computed draw: preview (not stored) or the published result. */
export interface DrawView {
  poolSize: number;
  winnerCount: number;
  tickets: Ticket[];
  notice: string | null;
}

export interface RaffleDashboard {
  season: RaffleSeason;
  participants: Participant[];
  /** The published draw once run, else null. */
  published: DrawView | null;
}

type Denied = { status: 403 | 404 | 500; formError: string };
type Locked = { status: 409; formError: string };

export type DashboardResult =
  { status: 200; dashboard: RaffleDashboard } | Denied;
export type PreviewRaffleResult = { status: 200; draw: DrawView } | Denied;
export type RunRaffleResult =
  { status: 200; dashboard: RaffleDashboard } | Locked | Denied;
export type VerifyRaffleResult =
  | { status: 200; drawn: false }
  | { status: 200; drawn: true; verified: boolean; expected: Ticket[] }
  | Denied;
export type UpdateRaffleConfigResult =
  | { status: 200; season: RaffleSeason }
  | { status: 400; fieldErrors: RaffleConfigFieldErrors }
  | Locked
  | Denied;

export interface RaffleActions {
  getDashboard(seasonId: string): Promise<DashboardResult>;
  previewRaffle(seasonId: string): Promise<PreviewRaffleResult>;
  runRaffle(seasonId: string): Promise<RunRaffleResult>;
  verifyRaffle(seasonId: string): Promise<VerifyRaffleResult>;
  updateRaffleConfig(
    seasonId: string,
    input: RaffleConfigInput
  ): Promise<UpdateRaffleConfigResult>;
}

/** Reads under the caller's RLS (user-scoped client). */
export interface RaffleReader {
  getSeason(seasonId: string): Promise<RaffleSeason | null>;
  /** Every review in the season, all pages. */
  listSeasonReviews(seasonId: string): Promise<ReviewRow[]>;
  /** users.display_name for the given ids. */
  listDisplayNames(userIds: readonly string[]): Promise<Map<string, string>>;
}

export interface RaffleWriter {
  /** User-scoped UPDATE of the three inputs; the PT409 trigger guards it. */
  saveConfig(
    seasonId: string,
    config: RaffleConfigInput
  ): Promise<RaffleSeason | null>;
  /**
   * Writes pool_snapshot, winners and raffle_drawn_at once, only where
   * raffle_drawn_at is still null and the configuration still equals
   * `drawnWith` (the values the draw was computed from). Returns false when
   * another run won or the configuration changed meanwhile.
   */
  finalize(
    seasonId: string,
    result: { poolSnapshot: string[]; winners: string[]; drawnAt: string },
    drawnWith: RaffleConfigInput
  ): Promise<boolean>;
}

export interface RaffleDeps {
  isSignedIn(): Promise<boolean>;
  getSession(): Promise<ExplorerSession | null>;
  getReader(): RaffleReader;
  getWriter(): RaffleWriter;
  now(): Date;
  /** Step name and database error code only (A09). */
  logError?(step: string, code: string | undefined): void;
  /** Raffle runs are logged without ids or names (A09). */
  logRun?(event: string): void;
}

export const RAFFLE_MESSAGES = {
  forbidden: "Only organizers can do that.",
  seasonMissing: "That season doesn't exist.",
  alreadyDrawn:
    "This raffle has already been drawn. Published results can't change.",
  configChanged:
    "The raffle settings changed while drawing, so nothing was published. Check them and run again.",
  failed: "Something went wrong. Try again.",
} as const;

const forbidden = () => ({
  status: 403 as const,
  formError: RAFFLE_MESSAGES.forbidden,
});
const missing = () => ({
  status: 404 as const,
  formError: RAFFLE_MESSAGES.seasonMissing,
});
const locked = (): Locked => ({
  status: 409,
  formError: RAFFLE_MESSAGES.alreadyDrawn,
});
const configChanged = (): Locked => ({
  status: 409,
  formError: RAFFLE_MESSAGES.configChanged,
});

/** Thrown inside an action to return a result early. */
class Stop {
  constructor(readonly result: Denied | Locked) {}
}

export function createRaffleActions(deps: RaffleDeps): RaffleActions {
  const log =
    deps.logError ??
    ((step: string, code: string | undefined) =>
      console.error(`[raffle] ${step} failed`, code));
  const logRun =
    deps.logRun ?? ((event: string) => console.info(`[raffle] ${event}`));

  /** Maps a thrown error to a result; logs the step and code only (A09). */
  function fail(error: unknown, step: string): Denied | Locked {
    if (error instanceof Stop) return error.result;
    const code = error instanceof DatabaseError ? error.code : undefined;
    log(step, code);
    switch (code) {
      case "PT409":
        return locked();
      case "42501":
      case "PT403":
        return forbidden();
      case "PT404":
      case "23503":
        return missing();
    }
    return { status: 500, formError: RAFFLE_MESSAGES.failed };
  }

  /**
   * Clerk session → GUID → users.role ADMIN → the season. Throws Stop with
   * 403 / 404; the caller's catch turns it into the result.
   */
  async function authorize(
    action: string,
    seasonId: string
  ): Promise<{ reader: RaffleReader; season: RaffleSeason }> {
    const session = await deps.getSession();
    if (session?.role !== "ADMIN") {
      log(`${action}.authorize`, "forbidden");
      throw new Stop(forbidden());
    }
    const reader = deps.getReader();
    const season = await reader.getSeason(seasonId);
    if (!season) throw new Stop(missing());
    return { reader, season };
  }

  /** Signed-in and id checks that need no database work. */
  async function precheck(seasonId: string): Promise<Denied | null> {
    if (!(await deps.isSignedIn())) return forbidden();
    if (!isGuid(seasonId)) return missing();
    return null;
  }

  async function drawView(
    reader: RaffleReader,
    season: RaffleSeason,
    pool: readonly string[],
    winners: readonly string[]
  ): Promise<DrawView> {
    const names = await reader.listDisplayNames(winners);
    return {
      poolSize: pool.length,
      winnerCount: season.winnerCount,
      tickets: ticketsFor(season.name, winners, names),
      notice: drawNotice(pool.length, season.winnerCount),
    };
  }

  async function dashboard(
    reader: RaffleReader,
    season: RaffleSeason
  ): Promise<RaffleDashboard> {
    const reviews = await reader.listSeasonReviews(season.id);
    const userIds = [...new Set(reviews.map((r) => r.userId))];
    const names = await reader.listDisplayNames(userIds);
    const drawn = season.raffleDrawnAt !== null;
    return {
      season,
      participants: buildParticipants(
        reviews,
        names,
        season,
        drawn ? season.winners : []
      ),
      published: drawn
        ? await drawView(reader, season, season.poolSnapshot, season.winners)
        : null,
    };
  }

  async function getDashboard(seasonId: string): Promise<DashboardResult> {
    const denied = await precheck(seasonId);
    if (denied) return denied;
    let step = "getDashboard.read";
    try {
      const { reader, season } = await authorize("getDashboard", seasonId);
      step = "getDashboard.reviews";
      return { status: 200, dashboard: await dashboard(reader, season) };
    } catch (error) {
      const result = fail(error, step);
      return result.status === 409 ? { ...result, status: 500 } : result;
    }
  }

  async function previewRaffle(seasonId: string): Promise<PreviewRaffleResult> {
    const denied = await precheck(seasonId);
    if (denied) return denied;
    try {
      const { reader, season } = await authorize("previewRaffle", seasonId);
      const pool = eligiblePool(
        await reader.listSeasonReviews(seasonId),
        season.minCheckins
      );
      const winners = drawWinners(pool, season.publicSeed, season.winnerCount);
      return {
        status: 200,
        draw: await drawView(reader, season, pool, winners),
      };
    } catch (error) {
      const result = fail(error, "previewRaffle.read");
      return result.status === 409 ? { ...result, status: 500 } : result;
    }
  }

  async function runRaffle(seasonId: string): Promise<RunRaffleResult> {
    const denied = await precheck(seasonId);
    if (denied) return denied;
    let step = "runRaffle.read";
    try {
      const { reader, season } = await authorize("runRaffle", seasonId);
      if (season.raffleDrawnAt !== null) return locked();

      const pool = eligiblePool(
        await reader.listSeasonReviews(seasonId),
        season.minCheckins
      );
      const winners = drawWinners(pool, season.publicSeed, season.winnerCount);
      step = "runRaffle.finalize";
      const written = await deps.getWriter().finalize(
        seasonId,
        { poolSnapshot: pool, winners, drawnAt: deps.now().toISOString() },
        {
          minCheckins: season.minCheckins,
          winnerCount: season.winnerCount,
          publicSeed: season.publicSeed,
        }
      );
      if (!written) {
        // 0 rows: either another run published first, or an organizer saved
        // new settings after this run read them. Nothing was written.
        step = "runRaffle.recheck";
        const now = await reader.getSeason(seasonId);
        if (!now) return missing();
        return now.raffleDrawnAt !== null ? locked() : configChanged();
      }
      logRun(`raffle drawn: pool ${pool.length}, winners ${winners.length}`);

      step = "runRaffle.reload";
      const published = await reader.getSeason(seasonId);
      if (!published) return missing();
      return { status: 200, dashboard: await dashboard(reader, published) };
    } catch (error) {
      return fail(error, step);
    }
  }

  async function verifyRaffle(seasonId: string): Promise<VerifyRaffleResult> {
    const denied = await precheck(seasonId);
    if (denied) return denied;
    try {
      const { reader, season } = await authorize("verifyRaffle", seasonId);
      if (season.raffleDrawnAt === null) return { status: 200, drawn: false };
      const { verified, expected } = verifyDraw({
        poolSnapshot: season.poolSnapshot,
        publicSeed: season.publicSeed,
        winnerCount: season.winnerCount,
        publishedWinners: season.winners,
      });
      const names = await reader.listDisplayNames(expected);
      return {
        status: 200,
        drawn: true,
        verified,
        expected: ticketsFor(season.name, expected, names),
      };
    } catch (error) {
      const result = fail(error, "verifyRaffle.read");
      return result.status === 409 ? { ...result, status: 500 } : result;
    }
  }

  async function updateRaffleConfig(
    seasonId: string,
    input: RaffleConfigInput
  ): Promise<UpdateRaffleConfigResult> {
    const denied = await precheck(seasonId);
    if (denied) return denied;
    const parsed = parseRaffleConfig(input);
    if (!parsed.ok) return { status: 400, fieldErrors: parsed.fieldErrors };
    let step = "updateRaffleConfig.read";
    try {
      const { season } = await authorize("updateRaffleConfig", seasonId);
      if (season.raffleDrawnAt !== null) return locked();
      step = "updateRaffleConfig.update";
      const saved = await deps.getWriter().saveConfig(seasonId, parsed.data);
      return saved ? { status: 200, season: saved } : missing();
    } catch (error) {
      return fail(error, step);
    }
  }

  return {
    getDashboard,
    previewRaffle,
    runRaffle,
    verifyRaffle,
    updateRaffleConfig,
  };
}
