"use client";

import type { FormEvent } from "react";
import {
  FLAVOR_CHIPS,
  MOOD_CHIPS,
  PROMPT_MAX,
  TIME_BUDGETS,
  TRAVEL_MODES,
  type ConciergeFieldErrors,
  type ConciergeInput,
  type TimeBudget,
} from "@/lib/concierge/planRoute";
import { SPEED_KMH, type TravelMode } from "@/lib/concierge/geo";
import { noteLength } from "@/lib/validations/review";

export interface PlannerFormProps {
  value: ConciergeInput;
  onChange: (value: ConciergeInput) => void;
  onSubmit: () => void;
  pending: boolean;
  fieldErrors: ConciergeFieldErrors;
}

const MODE_LABELS: Record<TravelMode, string> = { foot: "Foot", bike: "Bike" };

function toggle(list: readonly string[], chip: string): string[] {
  return list.includes(chip) ? list.filter((c) => c !== chip) : [...list, chip];
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="font-label text-xs font-semibold text-burg">
      {error}
    </p>
  );
}

interface ChipGroupProps {
  label: string;
  chips: readonly string[];
  selected: readonly string[];
  onToggle: (chip: string) => void;
  error?: string;
}

function ChipGroup({
  label,
  chips,
  selected,
  onToggle,
  error,
}: ChipGroupProps) {
  const errorId = `${label.toLowerCase()}-error`;
  return (
    <div className="flex flex-col gap-2">
      <p className="font-label text-xs font-semibold tracking-[0.18em] text-muted">
        {label.toUpperCase()}
      </p>
      <div
        role="group"
        aria-label={label}
        aria-describedby={error ? errorId : undefined}
        className="flex flex-wrap gap-2"
      >
        {chips.map((chip) => {
          const on = selected.includes(chip);
          return (
            <button
              key={chip}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(chip)}
              className={`awa-btn px-3 py-1 font-label text-sm font-semibold ${
                on ? "bg-burg text-pink" : "bg-paper text-ink"
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>
      <FieldError id={errorId} error={error} />
    </div>
  );
}

export function PlannerForm({
  value,
  onChange,
  onSubmit,
  pending,
  fieldErrors,
}: PlannerFormProps) {
  const set = (patch: Partial<ConciergeInput>) =>
    onChange({ ...value, ...patch });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="awa-card flex flex-col gap-6 bg-surface"
    >
      <div className="flex flex-col gap-2">
        <label
          htmlFor="concierge-prompt"
          className="font-label text-xs font-semibold tracking-[0.18em] text-muted"
        >
          DESCRIBE YOUR IDEAL CRAWL
        </label>
        <textarea
          id="concierge-prompt"
          aria-label="Describe your ideal crawl"
          aria-describedby="concierge-prompt-count"
          rows={4}
          value={value.prompt}
          onChange={(e) => set({ prompt: e.target.value })}
          placeholder="A slow, rainy afternoon with a good book and a bright pour-over…"
          className="rounded-slot border-2 border-ink bg-paper p-3 font-sans text-base text-ink"
        />
        <p
          id="concierge-prompt-count"
          className="self-end font-mono text-xs text-muted"
        >
          {noteLength(value.prompt)}/{PROMPT_MAX}
        </p>
        <FieldError id="prompt-error" error={fieldErrors.prompt} />
      </div>

      <ChipGroup
        label="Mood"
        chips={MOOD_CHIPS}
        selected={value.moods}
        onToggle={(chip) => set({ moods: toggle(value.moods, chip) })}
        error={fieldErrors.moods}
      />
      <ChipGroup
        label="Flavor"
        chips={FLAVOR_CHIPS}
        selected={value.flavors}
        onToggle={(chip) => set({ flavors: toggle(value.flavors, chip) })}
        error={fieldErrors.flavors}
      />

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="concierge-budget"
            className="font-label text-xs font-semibold tracking-[0.18em] text-muted"
          >
            TIME BUDGET
          </label>
          <select
            id="concierge-budget"
            aria-label="Time budget"
            value={value.timeBudget}
            onChange={(e) =>
              set({ timeBudget: Number(e.target.value) as TimeBudget })
            }
            className="rounded-full border-2 border-ink bg-paper px-4 py-2 font-label text-sm font-semibold text-ink"
          >
            {TIME_BUDGETS.map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
          <FieldError id="budget-error" error={fieldErrors.timeBudget} />
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-label text-xs font-semibold tracking-[0.18em] text-muted">
            TRAVEL MODE
          </p>
          <div
            role="radiogroup"
            aria-label="Travel mode"
            className="flex gap-2"
          >
            {TRAVEL_MODES.map((mode) => (
              <label
                key={mode}
                className={`awa-btn cursor-pointer px-4 py-2 font-label text-sm font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mustard ${
                  value.mode === mode
                    ? "bg-burg text-pink"
                    : "bg-paper text-ink"
                }`}
              >
                <input
                  type="radio"
                  name="concierge-mode"
                  value={mode}
                  checked={value.mode === mode}
                  onChange={() => set({ mode })}
                  className="sr-only"
                />
                {MODE_LABELS[mode]} · {SPEED_KMH[mode]} km/h
              </label>
            ))}
          </div>
          <FieldError id="mode-error" error={fieldErrors.mode} />
        </div>
      </div>

      <p className="font-serif text-base italic text-muted">
        Each stop includes a 20 minute visit.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="awa-btn self-start bg-mustard px-6 py-2 font-label text-sm font-bold tracking-[0.12em] text-ink"
      >
        {pending ? "Planning…" : "Plan my route"}
      </button>
    </form>
  );
}
