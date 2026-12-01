"use client";

import { useEffect, useRef } from "react";
import { CheckInForm } from "@/components/dossier/CheckInForm";
import type { CreatedReview, SubmitReview } from "@/components/dossier/checkIn";
import { CARD_INKS } from "@/components/explore/skins";
import type { ExploreStop } from "@/components/explore/types";
import { STORE_SKINS } from "@/components/storefront";
import { signInLocation } from "@/lib/auth/rbac";
import {
  appleMapsUrl,
  criterionAverages,
  formatRating,
  googleMapsUrl,
  skinIndex,
} from "@/lib/exploreUtils";
import type { ExplorerSession } from "@/lib/types/explore";

// Archive dates are stored in UTC and shown in Vancouver time.
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Vancouver",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const CRITERIA = [
  { key: "coffeeQuality", label: "Coffee quality" },
  { key: "ambiance", label: "Ambiance" },
  { key: "workspaceFriendliness", label: "Workspace friendliness" },
] as const;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface CafeDossierDrawerProps {
  stop: ExploreStop;
  onClose: () => void;
  /** `null` shows the Google sign-in prompt instead of the form (AC 5.1). */
  session: ExplorerSession | null;
  onSubmitReview: SubmitReview;
  onReviewCreated: (result: CreatedReview) => void;
}

export function CafeDossierDrawer({
  stop: s,
  onClose,
  session,
  onSubmitReview,
  onReviewCreated,
}: CafeDossierDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = `dossier-${s.cafe.id}`;
  const criteria = criterionAverages(s.reviews);
  const skin = skinIndex(s.index);
  const notes = [...s.reviews].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  useEffect(() => {
    const returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // aria-modal: keep Tab / Shift+Tab cycling inside the drawer.
      const dialog = dialogRef.current;
      if (e.key !== "Tab" || !dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      returnFocus?.focus();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[rgba(43,27,23,0.35)]"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-lg animate-drawer-in flex-col overflow-y-auto rounded-l-drawer border-l-2 border-ink bg-paper"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b-2 border-ink bg-pink px-6 py-5">
          <div>
            <p className="font-label text-xs font-bold tracking-[0.18em] text-burg">
              STOP {s.stop} · {s.stamped ? "STAMPED" : "NOT YET STAMPED"}
            </p>
            <h2
              id={titleId}
              className="font-display text-2xl font-bold leading-tight text-burg"
            >
              {s.cafe.name}
            </h2>
            <p className="text-sm text-muted">{s.cafe.address}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close dossier"
            onClick={onClose}
            className="awa-btn flex h-9 w-9 shrink-0 items-center justify-center bg-paper text-ink"
          >
            ✕
          </button>
        </header>

        <div className="flex flex-col gap-6 px-6 py-6">
          <section aria-label="Ratings" className="flex flex-col gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-bold text-burg">
                {formatRating(s.rating)}
              </span>
              {s.rating !== null && (
                <span className="text-sm text-muted">
                  / 5 · {s.reviews.length}{" "}
                  {s.reviews.length === 1 ? "review" : "reviews"}
                </span>
              )}
            </div>
            {criteria &&
              CRITERIA.map(({ key, label }) => (
                <div key={key} className="flex flex-col gap-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{label}</span>
                    <span>{criteria[key].toFixed(1)}</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={1}
                    aria-valuemax={5}
                    aria-valuenow={criteria[key]}
                    className="h-[10px] overflow-hidden rounded-full border border-ink bg-paper"
                  >
                    <div
                      className="h-full rounded-full bg-mustard"
                      style={{ width: `${(criteria[key] / 5) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            <div className="flex flex-wrap gap-1">
              {s.cafe.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-ink bg-paper px-2 py-0.5 text-[11px] font-semibold"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>

          <section
            aria-label="Community tasting notes"
            className="flex flex-col gap-3"
          >
            <h3 className="font-label text-xs font-bold tracking-[0.18em] text-burg">
              COMMUNITY TASTING NOTES
            </h3>
            {notes.length === 0 ? (
              <p className="text-sm text-muted">
                No tasting notes yet — be the first to stamp this stop.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {notes.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-card border-2 border-ink bg-surface p-3 text-sm"
                  >
                    <p className="font-serif text-base italic">“{r.note}”</p>
                    <p className="mt-2 font-mono text-[11px] text-muted">
                      {r.authorName} ·{" "}
                      {dateFormat.format(new Date(r.createdAt))} · C
                      {r.coffeeQuality}/A{r.ambiance}/W
                      {r.workspaceFriendliness}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Directions" className="flex flex-wrap gap-3">
            <a
              href={googleMapsUrl(s.cafe)}
              target="_blank"
              rel="noopener noreferrer"
              className="awa-btn bg-paper px-4 py-2 font-label text-sm font-semibold"
            >
              Open in Google Maps
            </a>
            <a
              href={appleMapsUrl(s.cafe)}
              target="_blank"
              rel="noopener noreferrer"
              className="awa-btn bg-paper px-4 py-2 font-label text-sm font-semibold"
            >
              Open in Apple Maps
            </a>
          </section>

          <section aria-label="Check in">
            {session ? (
              <CheckInForm
                cafeId={s.cafe.id}
                cafeName={s.cafe.name}
                tone={{
                  fill: STORE_SKINS[skin].wall,
                  ink: CARD_INKS[skin],
                }}
                onSubmitReview={onSubmitReview}
                onCreated={onReviewCreated}
              />
            ) : (
              <div className="flex flex-col items-start gap-3 rounded-card border-[1.5px] border-dashed border-lockedLine bg-lockedBg p-4 text-sm text-lockedInk">
                <p>
                  Sign in to rate this café and leave a tasting note — your
                  first check-in unlocks its colours.
                </p>
                <a
                  // AC 5.1: Clerk's Google sign-in, then back to this drawer.
                  href={signInLocation(`/?cafe=${s.cafe.id}`)}
                  className="awa-btn bg-burg px-4 py-2 font-label text-sm font-bold tracking-[0.08em] text-pink"
                >
                  Sign in with Google to check in
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
