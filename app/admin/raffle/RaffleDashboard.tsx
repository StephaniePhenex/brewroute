"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { SeasonBadge } from "@/components/admin/SeasonBadge";
import { Toast } from "@/components/admin/Toast";
import type { ToastMessage } from "@/components/admin/contracts";
import type { AdminSeason } from "@/lib/queries/admin";
import type { RaffleConfigFieldErrors } from "@/app/admin/raffle/config";
import { statusLabel, type Ticket } from "@/app/admin/raffle/raffle";
import type {
  DrawView,
  RaffleActions,
  RaffleDashboard as Dashboard,
} from "@/app/admin/raffle/raffleActions";

/** The Server Actions the desk calls; each re-checks ADMIN on the server. */
export type RaffleDeskActions = Pick<
  RaffleActions,
  "previewRaffle" | "runRaffle" | "verifyRaffle" | "updateRaffleConfig"
>;

export interface RaffleDashboardProps {
  seasons: AdminSeason[];
  dashboard: Dashboard | null;
  actions: RaffleDeskActions;
}

type Banner = { status: number; message: string } | null;
type Audit =
  | null
  | { drawn: false }
  | { drawn: true; verified: boolean; expected: Ticket[] };

const CARD = "rounded-card border-2 border-ink bg-paper p-5 shadow-hard";
const BUTTON =
  "awa-btn px-4 py-2 font-label text-sm font-semibold tracking-[0.12em] disabled:cursor-not-allowed disabled:opacity-60";
const INPUT =
  "w-full rounded-full border-2 border-ink bg-surface px-4 py-2 font-label text-sm text-ink disabled:opacity-60";

/** UTC date, so server and client render the same text. */
const day = (iso: string) => iso.slice(0, 10);

function TicketStubs({ tickets, label }: { tickets: Ticket[]; label: string }) {
  if (tickets.length === 0) {
    return (
      <p className="font-serif italic text-ink">No tickets were issued.</p>
    );
  }
  return (
    <ol aria-label={label} className="flex flex-wrap gap-3">
      {tickets.map((t) => (
        <li
          key={t.code}
          className="flex flex-col rounded-[12px] border-2 border-dashed border-ink bg-mustard px-4 py-2 text-ink shadow-hard"
        >
          <span className="font-mono text-sm font-bold">{t.code}</span>
          <span className="font-label text-xs tracking-[0.08em]">{t.name}</span>
        </li>
      ))}
    </ol>
  );
}

function DrawSummary({ draw }: { draw: DrawView }) {
  return (
    <p className="font-label text-xs tracking-[0.08em] text-ink">
      {draw.poolSize} eligible · {draw.winnerCount} prize
      {draw.winnerCount === 1 ? "" : "s"}
      {draw.notice && (
        <span className="mt-2 block font-serif text-base italic">
          {draw.notice}
        </span>
      )}
    </p>
  );
}

/**
 * Asks before Run publishes, because the draw is permanent (AC 3.2, 3.6).
 * Same pattern as NewSeasonModal: scrim, aria-modal, Escape closes. Focus
 * starts on Cancel, the safe choice.
 */
function ConfirmRun({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const id = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  const busy = useRef(pending);
  busy.current = pending;

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy.current) cancel.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[rgba(43,27,23,0.35)]"
        onClick={() => !pending && onCancel()}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        className="relative w-full max-w-md rounded-drawer border-2 border-ink bg-paper shadow-hard-lg"
      >
        <header className="rounded-t-drawer border-b-2 border-ink bg-pink px-6 py-4">
          <h2
            id={`${id}-title`}
            className="font-display text-xl font-bold text-burg"
          >
            Publish the raffle results?
          </h2>
        </header>
        <div className="flex flex-col gap-4 px-6 py-5">
          <p id={`${id}-desc`} className="font-serif text-base text-ink">
            This can&apos;t be undone. It publishes the winners, the pool
            snapshot and the draw time. The seed, winner count and min check-ins
            lock, and the raffle can&apos;t be drawn again.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              ref={cancelRef}
              type="button"
              disabled={pending}
              onClick={onCancel}
              className={`${BUTTON} bg-paper text-burg`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={onConfirm}
              className={`${BUTTON} bg-burg text-pink`}
            >
              {pending ? "Publishing…" : "Publish winners"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RaffleDashboard({
  seasons,
  dashboard: initial,
  actions,
}: RaffleDashboardProps) {
  const [dashboard, setDashboard] = useState(initial);
  const [form, setForm] = useState(() => ({
    minCheckins: String(initial?.season.minCheckins ?? ""),
    winnerCount: String(initial?.season.winnerCount ?? ""),
    publicSeed: initial?.season.publicSeed ?? "",
  }));
  const [fieldErrors, setFieldErrors] = useState<RaffleConfigFieldErrors>({});
  const [preview, setPreview] = useState<DrawView | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [audit, setAudit] = useState<Audit>(null);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Set synchronously, so a double click can't start two runs before the
  // disabled state renders.
  const publishing = useRef(false);
  const unsavedId = useId();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const nav = (
    <nav aria-label="Raffle season" className="mb-8">
      <ul className="flex flex-wrap gap-2">
        {seasons.map((s) => (
          <li key={s.id}>
            <Link
              href={`/admin/raffle?season=${s.id}`}
              aria-current={s.id === initial?.season.id ? "page" : undefined}
              className="flex items-center gap-2 rounded-full border-2 border-ink bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg aria-[current=page]:bg-pink"
            >
              {s.name} <SeasonBadge status={s.status} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );

  if (!dashboard) {
    return (
      <main className="bg-paper px-6 pb-20 pt-10 md:px-12">
        {nav}
        <p className="font-serif text-lg italic text-ink">
          No season to draw yet. Create one on the CAFÉS tab.
        </p>
      </main>
    );
  }

  const { season, participants, published } = dashboard;
  const drawn = season.raffleDrawnAt !== null;
  // Preview and Run read the saved settings, so edits must be saved first.
  const unsaved =
    !drawn &&
    (form.minCheckins !== String(season.minCheckins) ||
      form.winnerCount !== String(season.winnerCount) ||
      form.publicSeed !== season.publicSeed);

  async function run<T extends { status: number }>(
    call: () => Promise<T>,
    onOk: (result: T) => void
  ) {
    setPending(true);
    setBanner(null);
    try {
      const result = await call();
      if (result.status === 200) onOk(result);
      else if ("formError" in result && typeof result.formError === "string") {
        setBanner({ status: result.status, message: result.formError });
      }
      return result;
    } finally {
      setPending(false);
    }
  }

  async function saveConfig(event: FormEvent) {
    event.preventDefault();
    setFieldErrors({});
    const result = await run(
      () =>
        actions.updateRaffleConfig(season.id, {
          minCheckins: Number(form.minCheckins),
          winnerCount: Number(form.winnerCount),
          publicSeed: form.publicSeed,
        }),
      (ok) => {
        if ("season" in ok) {
          setDashboard({ ...dashboard!, season: ok.season });
          // Show the values as saved (the server may have cleaned them).
          setForm({
            minCheckins: String(ok.season.minCheckins),
            winnerCount: String(ok.season.winnerCount),
            publicSeed: ok.season.publicSeed,
          });
          setPreview(null);
          setToast({ status: 200, message: "Raffle config saved." });
        }
      }
    );
    if (result.status === 400 && "fieldErrors" in result) {
      setFieldErrors(result.fieldErrors);
    }
  }

  async function publish() {
    if (publishing.current) return;
    publishing.current = true;
    try {
      await run(
        () => actions.runRaffle(season.id),
        (ok) => {
          if (!("dashboard" in ok)) return;
          setDashboard(ok.dashboard);
          setPreview(null);
          setToast({ status: 200, message: "Raffle published." });
        }
      );
    } finally {
      publishing.current = false;
      setConfirming(false);
    }
  }

  const field = (
    name: keyof typeof form,
    label: string,
    type: "number" | "text"
  ) => (
    <label className="flex flex-col gap-1 font-label text-xs font-semibold tracking-[0.12em] text-burg">
      {label}
      <input
        type={type}
        min={type === "number" ? 1 : undefined}
        value={form[name]}
        disabled={drawn || pending}
        aria-invalid={fieldErrors[name] ? true : undefined}
        onChange={(e) => setForm({ ...form, [name]: e.target.value })}
        className={INPUT}
      />
      {fieldErrors[name] && (
        <span className="font-serif text-sm normal-case italic tracking-normal text-burg">
          {fieldErrors[name]}
        </span>
      )}
    </label>
  );

  return (
    <main className="bg-paper px-6 pb-20 pt-10 md:px-12">
      {nav}
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h2 className="font-display text-3xl font-bold text-burg">
          {season.name} raffle
        </h2>
        <SeasonBadge status={season.status} />
      </header>

      {banner && (
        <div
          role="alert"
          className="mb-6 flex items-stretch overflow-hidden rounded-card border-2 border-ink bg-paper shadow-hard"
        >
          <span
            className={`flex items-center px-3 font-mono text-sm font-bold ${banner.status === 409 ? "bg-mustard text-ink" : "bg-burg text-pink"}`}
          >
            {banner.status}
          </span>
          <p className="px-4 py-3 font-serif text-base text-ink">
            {banner.message}
          </p>
        </div>
      )}

      <div className="grid gap-7 lg:grid-cols-2">
        <section aria-label="Seed and rules" className={CARD}>
          <form
            onSubmit={saveConfig}
            noValidate
            className="flex flex-col gap-4"
          >
            {field("minCheckins", "Min check-ins", "number")}
            {field("winnerCount", "Winners", "number")}
            {field("publicSeed", "Public seed", "text")}
            {drawn && (
              <p className="font-serif italic text-ink">
                Drawn {day(season.raffleDrawnAt!)}: the inputs and results are
                locked.
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={drawn || pending}
                className={`${BUTTON} bg-paper text-burg`}
              >
                Save config
              </button>
              <button
                type="button"
                disabled={pending || unsaved}
                aria-describedby={unsaved ? unsavedId : undefined}
                onClick={() =>
                  run(
                    () => actions.previewRaffle(season.id),
                    (ok) => "draw" in ok && setPreview(ok.draw)
                  )
                }
                className={`${BUTTON} bg-sage text-ink`}
              >
                Preview draw
              </button>
              <button
                type="button"
                disabled={pending || unsaved}
                aria-describedby={unsaved ? unsavedId : undefined}
                onClick={() => setConfirming(true)}
                className={`${BUTTON} bg-burg text-pink`}
              >
                Run transparent raffle
              </button>
            </div>
            {unsaved && (
              <p id={unsavedId} className="font-serif text-sm italic text-burg">
                Save the config first: Preview and Run use the saved settings.
              </p>
            )}
          </form>
        </section>

        <div className="flex flex-col gap-7">
          {preview && (
            <section aria-label="Preview draw" className={CARD}>
              <h3 className="mb-2 font-display text-xl font-bold text-burg">
                Preview{" "}
                <span className="font-label text-xs tracking-[0.12em] text-ink">
                  Not published
                </span>
              </h3>
              <DrawSummary draw={preview} />
              <div className="mt-3">
                <TicketStubs
                  tickets={preview.tickets}
                  label="Preview tickets"
                />
              </div>
            </section>
          )}

          <section aria-label="Published winners" className={CARD}>
            <h3 className="mb-2 font-display text-xl font-bold text-burg">
              Winners
            </h3>
            {published ? (
              <>
                <DrawSummary draw={published} />
                <div className="mt-3">
                  <TicketStubs
                    tickets={published.tickets}
                    label="Winner tickets"
                  />
                </div>
              </>
            ) : (
              <p className="font-serif italic text-ink">Not drawn yet.</p>
            )}
          </section>

          <section aria-label="Audit" className={CARD}>
            <h3 className="mb-2 font-display text-xl font-bold text-burg">
              Audit
            </h3>
            <p className="mb-3 font-mono text-xs text-ink">
              seed {season.publicSeed} · winners {season.winnerCount}
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(
                  () => actions.verifyRaffle(season.id),
                  (ok) =>
                    "drawn" in ok &&
                    setAudit(
                      ok.drawn
                        ? {
                            drawn: true,
                            verified: ok.verified,
                            expected: ok.expected,
                          }
                        : { drawn: false }
                    )
                )
              }
              className={`${BUTTON} bg-paper text-burg`}
            >
              Verify draw
            </button>
            {audit && (
              <p className="mt-3 font-serif text-base text-ink">
                {!audit.drawn
                  ? "Not drawn yet: there is nothing to verify."
                  : audit.verified
                    ? "✓ Verified: replaying the pool snapshot with the public seed gives the published winners."
                    : "✗ The replay does not match the published winners."}
              </p>
            )}
          </section>
        </div>
      </div>

      <table
        aria-label="Participants"
        className="mt-10 w-full border-separate border-spacing-y-2 text-left font-label text-sm text-ink"
      >
        <thead className="text-xs tracking-[0.12em] text-burg">
          <tr>
            <th className="px-3">Explorer</th>
            <th className="px-3">Reviews</th>
            <th className="px-3">Unique cafés</th>
            <th className="px-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {participants.length === 0 && (
            <tr>
              <td colSpan={4} className="px-3 font-serif italic">
                No check-ins this season yet.
              </td>
            </tr>
          )}
          {participants.map((p) => (
            <tr key={p.userId} className="bg-surface">
              <td className="rounded-l-[12px] border-y-2 border-l-2 border-ink px-3 py-2">
                {p.name}
              </td>
              <td className="border-y-2 border-ink px-3 py-2">
                {p.totalReviews}
              </td>
              <td className="border-y-2 border-ink px-3 py-2">
                {p.uniqueCafes}
                {p.repeatVisits > 0 && (
                  <span className="ml-2 text-xs italic">
                    ({p.repeatVisits} repeat)
                  </span>
                )}
              </td>
              <td className="rounded-r-[12px] border-y-2 border-r-2 border-ink px-3 py-2 font-semibold">
                {statusLabel(p.status)}
                {p.status.kind === "winner" && (
                  <span className="ml-2 font-mono text-xs">
                    {p.status.ticket}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {confirming && (
        <ConfirmRun
          pending={pending}
          onCancel={() => setConfirming(false)}
          onConfirm={publish}
        />
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </main>
  );
}
