"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import {
  NOTE_MAX,
  NOTE_MIN,
  noteError,
  noteLength,
  validateCheckIn,
  type CheckInDraft,
  type CheckInErrors,
  type CreatedReview,
  type ScoreField,
  type SubmitReview,
} from "@/components/dossier/checkIn";
import { ScorePicker } from "@/components/dossier/ScorePicker";
import { StampUnlock, type StampTone } from "@/components/dossier/StampUnlock";

const CRITERIA: readonly { field: ScoreField; label: string }[] = [
  { field: "coffeeQuality", label: "Coffee quality" },
  { field: "ambiance", label: "Ambiance" },
  { field: "workspaceFriendliness", label: "Workspace friendliness" },
];

const EMPTY_DRAFT: CheckInDraft = {
  coffeeQuality: null,
  ambiance: null,
  workspaceFriendliness: null,
  note: "",
};

const GENERIC_ERROR = "Your check-in was not saved. Please try again.";
const FIELD_ERRORS = "Check the highlighted fields.";

function assignLocation(location: string) {
  window.location.assign(location);
}

type Phase = "editing" | "submitting" | "stamped" | "saved";

export interface CheckInFormProps {
  cafeId: string;
  cafeName: string;
  /** The café's pastel skin, revealed by the stamp unlock. */
  tone: StampTone;
  /** Injected so the drawer can pass the `createReview` Server Action. */
  onSubmitReview: SubmitReview;
  /** Called with the 201 so the explorer can re-derive stamp state. */
  onCreated?: (result: CreatedReview) => void;
  /** Follows a 302 to sign-in; defaults to a full-page navigation. */
  onRedirect?: (location: string) => void;
}

export function CheckInForm({
  cafeId,
  cafeName,
  tone,
  onSubmitReview,
  onCreated,
  onRedirect = assignLocation,
}: CheckInFormProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const counterId = `${id}-counter`;
  const noteErrorId = `${id}-note-error`;

  const [draft, setDraft] = useState<CheckInDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<CheckInErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("editing");
  // Guards against a second submit landing before React re-renders.
  const inFlight = useRef(false);

  const submitting = phase === "submitting";

  function setScore(field: ScoreField, score: number) {
    setDraft((d) => ({ ...d, [field]: score }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function setNote(note: string) {
    setDraft((d) => ({ ...d, note }));
    if (attempted) setErrors((e) => ({ ...e, note: noteError(note) }));
  }

  function reset() {
    setDraft(EMPTY_DRAFT);
    setErrors({});
    setAttempted(false);
    setAlert(null);
    setPhase("editing");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return;
    setAttempted(true);
    setAlert(null);

    const result = validateCheckIn(cafeId, draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }

    inFlight.current = true;
    setPhase("submitting");
    try {
      const response = await onSubmitReview(result.input);
      switch (response.status) {
        case 201:
          setPhase(response.firstStamp ? "stamped" : "saved");
          onCreated?.(response);
          return;
        case 302:
          // Signed out since the drawer opened; sign-in returns to this café.
          onRedirect(response.location);
          break;
        case 400: {
          // cafeId has no input of its own, so it joins the form-level alert.
          const { cafeId: cafeError, ...fieldErrors } = response.fieldErrors;
          setErrors(fieldErrors);
          setAlert(response.formError ?? cafeError ?? FIELD_ERRORS);
          break;
        }
        default:
          setAlert(response.formError);
      }
    } catch {
      setAlert(GENERIC_ERROR);
    } finally {
      inFlight.current = false;
    }
    setPhase("editing");
  }

  if (phase === "stamped" || phase === "saved") {
    return (
      <div className="flex flex-col gap-3">
        {phase === "stamped" ? (
          <StampUnlock cafeName={cafeName} tone={tone} />
        ) : (
          <p
            role="status"
            className="rounded-card border-2 border-ink bg-surface p-4 text-sm shadow-hard"
          >
            Tasting note saved — this café was already stamped, so your stamp
            count is unchanged.
          </p>
        )}
        <button
          type="button"
          onClick={reset}
          className="awa-btn self-start bg-paper px-4 py-2 font-label text-sm font-semibold"
        >
          Add another note
        </button>
      </div>
    );
  }

  const length = noteLength(draft.note);

  return (
    <form
      aria-label={`Check in at ${cafeName}`}
      aria-busy={submitting}
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 rounded-card border-2 border-ink bg-surface p-4 shadow-hard"
    >
      <h3 className="font-label text-xs font-bold tracking-[0.18em] text-burg">
        CHECK IN &amp; RATE
      </h3>

      {alert && (
        <p
          role="alert"
          className="rounded-slot border-2 border-burg bg-paper px-3 py-2 text-sm font-semibold text-burg"
        >
          {alert}
        </p>
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-4">
        {CRITERIA.map(({ field, label }) => (
          <ScorePicker
            key={field}
            label={label}
            value={draft[field]}
            error={errors[field]}
            disabled={submitting}
            onChange={(score) => setScore(field, score)}
          />
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label
            htmlFor={noteId}
            className="font-label text-xs font-bold tracking-[0.12em] uppercase"
          >
            Tasting note
          </label>
          <span className="text-[11px] text-muted">
            {NOTE_MIN}–{NOTE_MAX} characters
          </span>
        </div>
        <textarea
          id={noteId}
          rows={4}
          value={draft.note}
          disabled={submitting}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={
            errors.note ? `${counterId} ${noteErrorId}` : counterId
          }
          placeholder="Bright and jammy, a quiet corner by the window…"
          className={`w-full resize-y rounded-slot border-2 bg-paper px-3 py-2 font-serif text-base ${
            errors.note ? "border-burg" : "border-ink"
          }`}
        />
        <div className="flex items-start justify-between gap-3">
          {errors.note ? (
            <p id={noteErrorId} className="text-xs font-semibold text-burg">
              {errors.note}
            </p>
          ) : (
            <span />
          )}
          <span
            id={counterId}
            data-testid="note-counter"
            className={`shrink-0 font-mono text-[11px] ${
              length > NOTE_MAX ? "font-bold text-burg" : "text-muted"
            }`}
          >
            {length}/{NOTE_MAX}
          </span>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="awa-btn self-start bg-burg px-5 py-2 font-label text-sm font-bold tracking-[0.08em] text-pink"
      >
        {submitting ? "Stamping…" : "Stamp this café"}
      </button>
    </form>
  );
}
