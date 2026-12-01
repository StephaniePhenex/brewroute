"use client";

import { useId } from "react";

const SCORES = [1, 2, 3, 4, 5] as const;

export interface ScorePickerProps {
  label: string;
  value: number | null;
  error?: string;
  disabled?: boolean;
  onChange: (score: number) => void;
}

/** Five 36×34 score squares backed by native radios (arrow keys for free). */
export function ScorePicker({
  label,
  value,
  error,
  disabled,
  onChange,
}: ScorePickerProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      <span
        id={labelId}
        className="font-label text-xs font-bold tracking-[0.12em] uppercase"
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="flex gap-2"
      >
        {SCORES.map((score) => (
          <label key={score} className="relative cursor-pointer">
            <input
              type="radio"
              name={id}
              value={score}
              checked={value === score}
              disabled={disabled}
              onChange={() => onChange(score)}
              className="peer sr-only"
            />
            <span
              className={`flex h-[34px] w-[36px] items-center justify-center rounded-slot border-2 font-label text-sm font-bold transition-transform duration-75 peer-checked:border-ink peer-checked:bg-mustard peer-checked:text-ink peer-checked:shadow-hard peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mustard peer-disabled:cursor-not-allowed peer-disabled:opacity-60 active:translate-x-[1px] active:translate-y-[1px] motion-reduce:transition-none ${
                error
                  ? "border-burg bg-paper text-burg"
                  : "border-ink bg-paper text-ink"
              }`}
            >
              {score}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="text-xs font-semibold text-burg">
          {error}
        </p>
      )}
    </div>
  );
}
