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

// Stored in UTC, shown in Vancouver time.
const archiveDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Vancouver",
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** UTC timestamp → Vancouver calendar date, e.g. `"Oct 4, 2026"`. */
export function formatArchiveDate(iso: string): string {
  return archiveDateFormat.format(new Date(iso));
}

export function seasonOptions(seasons: readonly Season[]): SeasonOption[] {
  return [
    { value: ALL_SEASONS, label: "All seasons" },
    ...seasons.map((s) => ({ value: s.id, label: `${s.name} · ${s.status}` })),
  ];
}

/** Reviews for the selected season (or all), newest first (AC 6.2). */
export function archiveEntries(
  source: ArchiveSource,
  session: ExplorerSession | null,
  seasonFilter: string
): ArchiveEntry[] {
  const cafes = new Map(source.cafes.map((c) => [c.id, c]));
  const seasons = new Map(source.seasons.map((s) => [s.id, s]));

  return source.reviews
    .filter((r) => seasonFilter === ALL_SEASONS || r.seasonId === seasonFilter)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((review) => {
      const cafe = cafes.get(review.cafeId);
      const own = session !== null && review.userId === session.userId;
      return {
        review,
        cafeName: cafe?.name ?? "Unknown café",
        retired: cafe ? cafe.deletedAt !== null : false,
        tags: cafe?.tags ?? [],
        seasonName: seasons.get(review.seasonId)?.name ?? "",
        author: own ? `${review.authorName} (you)` : review.authorName,
        own,
        date: formatArchiveDate(review.createdAt),
      };
    });
}
