// Pure model for the Community review archive (Issue #8, AC 6.1 / 6.2).
import type {
  Cafe,
  ExplorerSession,
  Review,
  Season,
} from "@/lib/types/explore";

/** `<select>` value for "All seasons". */
export const ALL_SEASONS = "all";

export interface SeasonOption {
  value: string;
  label: string;
}

export interface ArchiveEntry {
  review: Review;
  cafeName: string;
  /** From `cafes.deleted_at`: renders the `(retired)` label (AC 2.6). */
  retired: boolean;
  tags: string[];
  seasonName: string;
  /** Author name with `(you)` for the signed-in explorer. */
  author: string;
  own: boolean;
  /** Vancouver calendar date, e.g. `"Oct 4, 2026"`. */
  date: string;
}

export interface ArchiveSource {
  seasons: readonly Season[];
  cafes: readonly Cafe[];
  reviews: readonly Review[];
}

export function seasonOptions(seasons: readonly Season[]): SeasonOption[] {
  void seasons;
  throw new Error("seasonOptions: not implemented");
}

export function archiveEntries(
  source: ArchiveSource,
  session: ExplorerSession | null,
  seasonFilter: string
): ArchiveEntry[] {
  void [source, session, seasonFilter];
  throw new Error("archiveEntries: not implemented");
}
