import type { CSSProperties } from "react";
import Link from "next/link";
import { formatArchiveDate } from "@/components/archive/archive";
import { CARD_INKS } from "@/components/explore/skins";
import type { PassportStamp } from "@/components/stamp/passport";
import { STORE_SKINS } from "@/components/storefront";
import { formatRating, skinIndex } from "@/lib/exploreUtils";

// Design §3 STAMP: alternating perforated square postage stamps and circular
// postmarks, inked burg / slate / mustard, tilted -4° to 5°, staggered 90ms.
const POSTMARK_INKS = ["#6B2133", "#6B8299", "#D4A84F"] as const;
const TILTS = [-4, 3, -2, 5, -1, 2, -3, 4] as const;
const PERFORATION = 7;

export interface PassportStampCardProps {
  stamp: PassportStamp;
}

export function PassportStampCard({ stamp: s }: PassportStampCardProps) {
  const skin = skinIndex(s.index);
  const fill = s.stamped ? STORE_SKINS[skin].wall : "var(--color-lockedBg)";
  const ink = s.stamped ? CARD_INKS[skin] : "var(--color-lockedInk)";
  const postmark = s.index % 2 === 1;
  // stampIn ends at rotate(-4deg), so the outer tilt adds 4° to land on TILTS.
  const tilt = TILTS[s.index % TILTS.length]! + 4;

  const body = (
    <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
      <span className="font-label text-[11px] font-bold tracking-[0.18em]">
        STOP {s.stop}
      </span>
      <span className="font-display text-lg font-bold leading-tight">
        {s.cafe.name}
      </span>
      {s.stamped ? (
        <>
          {s.stampedAt && (
            <span className="font-label text-[11px] font-semibold tracking-[0.08em]">
              Stamped {formatArchiveDate(s.stampedAt)}
            </span>
          )}
          {s.latestNote && (
            <q
              className={`font-serif text-sm italic leading-snug ${
                postmark ? "line-clamp-2" : "line-clamp-3"
              }`}
            >
              {s.latestNote}
            </q>
          )}
          <span className="font-label text-[11px] font-semibold">
            You ★ {formatRating(s.ownRating)} · All ★ {formatRating(s.rating)}
          </span>
        </>
      ) : (
        <>
          <span className="font-label text-[11px] font-semibold tracking-[0.08em]">
            Not yet stamped
          </span>
          <span className="font-label text-[11px]">
            ★ {formatRating(s.rating)}
          </span>
          <Link
            href={`/?cafe=${encodeURIComponent(s.cafe.id)}`}
            className="mt-1 rounded-full border-[1.5px] border-dashed border-lockedLine px-2 py-0.5 font-label text-[11px] font-semibold hover:border-ink hover:text-ink"
          >
            Check in →
          </Link>
        </>
      )}
    </div>
  );

  // Always animated: under reduced motion globals.css makes stampIn instant,
  // and the stagger drops to 0 so nothing waits invisible.
  const animated = { "--stagger": `${s.index * 90}ms` } as CSSProperties;
  const animation =
    "animate-stamp-in [animation-delay:var(--stagger)] motion-reduce:[animation-delay:0ms]";

  return (
    <li
      data-testid={`stamp-${s.cafe.id}`}
      data-stamped={String(s.stamped)}
      style={{ transform: `rotate(${tilt}deg)` }}
      className="list-none"
    >
      {postmark ? (
        <div
          style={{
            ...animated,
            backgroundColor: fill,
            color: ink,
            borderColor: s.stamped
              ? POSTMARK_INKS[s.index % POSTMARK_INKS.length]
              : "var(--color-lockedLine)",
          }}
          className={`flex aspect-square items-center justify-center rounded-full p-6 transition-[background-color,color,filter] duration-500 motion-reduce:transition-none ${animation} ${
            s.stamped
              ? "border-[6px] border-double"
              : "border-2 border-dashed grayscale-[0.95]"
          }`}
        >
          {body}
        </div>
      ) : (
        <div
          style={{
            ...animated,
            padding: PERFORATION,
            // Paper-coloured holes on a ring around the stamp face.
            background: `radial-gradient(circle, var(--color-paper) ${
              PERFORATION / 2
            }px, transparent ${PERFORATION / 2 + 0.5}px) -${PERFORATION}px -${PERFORATION}px / ${
              PERFORATION * 2
            }px ${PERFORATION * 2}px, ${fill}`,
            filter: s.stamped
              ? "drop-shadow(3px 3px 0 #3B2621)"
              : "grayscale(0.95)",
          }}
          className={`aspect-[4/5] transition-[filter] duration-500 motion-reduce:transition-none ${animation}`}
        >
          <div
            style={{ color: ink }}
            className={`h-full rounded-badge p-3 ${
              s.stamped
                ? "border-2 border-ink"
                : "border-[1.5px] border-dashed border-lockedLine"
            }`}
          >
            {body}
          </div>
        </div>
      )}
    </li>
  );
}
