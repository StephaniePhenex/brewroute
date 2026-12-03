import { SeasonHeader } from "@/components/explore/SeasonHeader";
import type { Passport } from "@/components/stamp/passport";
import { PassportStampCard } from "@/components/stamp/PassportStampCard";
import type { Season } from "@/lib/types/explore";

export interface StampBookProps {
  /** Null between seasons: the book explains instead of showing stamps. */
  season: Season | null;
  passport: Passport | null;
}

export function StampBook({ season, passport }: StampBookProps) {
  return (
    <section aria-labelledby="passport-heading" className="flex flex-col gap-6">
      <h2
        id="passport-heading"
        className="self-start rounded-full border-2 border-ink bg-burg px-4 py-1 font-label text-sm font-bold tracking-[0.18em] text-pink shadow-hard"
      >
        Coffee Passport
      </h2>

      {season && passport ? (
        <>
          <SeasonHeader
            season={season}
            progress={passport.progress}
            raffleStatus={passport.status}
          />
          <ol
            aria-label="Passport stamps"
            className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 lg:grid-cols-5"
          >
            {passport.stamps.map((stamp) => (
              <PassportStampCard key={stamp.cafe.id} stamp={stamp} />
            ))}
          </ol>
        </>
      ) : (
        <p className="max-w-md font-serif text-lg italic text-muted">
          No season is running right now, so there are no stamps to collect.
          Past tasting notes are below.
        </p>
      )}
    </section>
  );
}
