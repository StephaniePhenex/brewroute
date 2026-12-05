import Link from "next/link";
import { formatKm, formatMinutes, routeHref } from "@/lib/concierge/format";
import type { Itinerary } from "@/lib/concierge/planRoute";
import { stopLabel } from "@/lib/exploreUtils";

export interface ItineraryCardProps {
  itinerary: Itinerary;
  narrative: string | null;
}

/** AC 7.4: duration, distance, ordered stops with legs and a cited note. */
export function ItineraryCard({ itinerary, narrative }: ItineraryCardProps) {
  const { stops } = itinerary;
  return (
    <article
      aria-label="Itinerary"
      className="awa-card flex flex-col gap-4 bg-paper text-ink"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-bold text-burg">
          Your route
        </h2>
        <p className="font-label text-sm font-bold tracking-[0.12em]">
          {formatMinutes(itinerary.totalMinutes)} ·{" "}
          {formatKm(itinerary.totalKm)} ·{" "}
          {itinerary.mode === "bike" ? "BIKE" : "FOOT"}
        </p>
      </div>

      {stops.length === 0 ? (
        <p className="font-serif text-lg italic text-muted">
          No cafés are live this season yet, so there&apos;s no route to plot.
        </p>
      ) : (
        <>
          {narrative && (
            <p className="font-serif text-lg italic text-ink">{narrative}</p>
          )}
          <ol className="flex flex-col gap-3">
            {stops.map((stop, index) => (
              <li
                key={stop.cafeId}
                className="flex gap-3 rounded-slot border-2 border-ink bg-surface p-3"
              >
                <span className="font-display text-xl font-bold text-burg">
                  {stopLabel(index)}
                </span>
                <div className="flex flex-col gap-1">
                  <p className="font-label text-base font-bold">
                    {stop.name}{" "}
                    <span className="font-mono text-xs font-normal text-muted">
                      {index === 0 ? "start" : `+${formatKm(stop.legKm)}`}
                    </span>
                  </p>
                  <blockquote className="font-serif text-base italic text-muted">
                    “{stop.citation}”
                  </blockquote>
                </div>
              </li>
            ))}
          </ol>
          <Link
            href={routeHref(stops)}
            className="awa-btn self-start bg-burg px-5 py-2 font-label text-sm font-bold tracking-[0.12em] text-pink"
          >
            Show route on map
          </Link>
        </>
      )}
    </article>
  );
}
