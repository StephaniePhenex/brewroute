"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type {
  AdminSeason,
  CreateSeasonResult,
  NewSeasonInput,
  SeasonField,
  SeasonFieldErrors,
} from "@/components/admin/contracts";

export interface NewSeasonModalProps {
  /** `createSeason`; its 400 field errors render inline (AC 1.3, 1.4). */
  onCreate: (input: NewSeasonInput) => Promise<CreateSeasonResult>;
  /** After a 201: select the new DRAFT as the managed season (AC 1.5). */
  onCreated: (season: AdminSeason) => void;
}

const INPUT =
  "w-full rounded-slot border-2 border-ink bg-paper px-3 py-2 text-ink aria-[invalid=true]:border-burg";
const LABEL = "font-label text-xs font-bold tracking-[0.14em] text-burg";

/** The `+ New seasonal theme` button and its modal (AC 1.2–1.5). */
export function NewSeasonModal({ onCreate, onCreated }: NewSeasonModalProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="awa-btn bg-burg px-4 py-2 font-label text-sm font-semibold tracking-[0.12em] text-pink"
      >
        + New seasonal theme
      </button>
      {/* Unmounting the dialog is what resets the form (AC 1.2). */}
      {open && (
        <NewSeasonDialog
          onClose={() => setOpen(false)}
          onCreate={onCreate}
          onCreated={(season) => {
            setOpen(false);
            onCreated(season);
          }}
        />
      )}
    </>
  );
}

interface NewSeasonDialogProps extends NewSeasonModalProps {
  onClose: () => void;
}

function NewSeasonDialog({
  onClose,
  onCreate,
  onCreated,
}: NewSeasonDialogProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({
    name: "",
    theme: "",
    minCheckins: "3",
    winnerCount: "1",
  });
  const [fieldErrors, setFieldErrors] = useState<SeasonFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // A ref keeps the listener (and the initial focus) from re-running when
  // the parent re-renders with a new onClose.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setFormError(null);
    const result = await onCreate({
      name: values.name,
      theme: values.theme,
      minCheckins: Number(values.minCheckins),
      winnerCount: Number(values.winnerCount),
    });
    setPending(false);
    if (result.status === 201) {
      onCreated(result.season);
    } else if (result.status === 400) {
      setFieldErrors(result.fieldErrors);
      setFormError(result.formError ?? null);
    } else {
      setFieldErrors({});
      setFormError(result.formError);
    }
  }

  function field(
    key: SeasonField,
    label: string,
    props: { type?: "text" | "number"; ref?: typeof nameRef } = {}
  ) {
    const error = fieldErrors[key];
    const inputId = `${id}-${key}`;
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className={LABEL}>
          {label}
        </label>
        <input
          ref={props.ref}
          id={inputId}
          type={props.type ?? "text"}
          min={props.type === "number" ? 1 : undefined}
          step={props.type === "number" ? 1 : undefined}
          value={values[key]}
          onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={INPUT}
        />
        {error && (
          <p
            id={`${inputId}-error`}
            className="text-xs font-semibold text-burg"
          >
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div
        data-testid="modal-scrim"
        aria-hidden="true"
        className="absolute inset-0 bg-[rgba(43,27,23,0.35)]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="relative w-full max-w-md rounded-drawer border-2 border-ink bg-paper shadow-hard-lg"
      >
        <header className="flex items-center justify-between gap-4 rounded-t-drawer border-b-2 border-ink bg-pink px-6 py-4">
          <h2
            id={`${id}-title`}
            className="font-display text-xl font-bold text-burg"
          >
            New seasonal theme
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="awa-btn flex h-9 w-9 items-center justify-center bg-paper text-ink"
          >
            ✕
          </button>
        </header>
        <form
          onSubmit={submit}
          noValidate
          className="flex flex-col gap-4 px-6 py-5"
        >
          {field("name", "Season name", { ref: nameRef })}
          {field("theme", "Theme")}
          <div className="grid grid-cols-2 gap-4">
            {field("minCheckins", "Min check-ins", { type: "number" })}
            {field("winnerCount", "Winners", { type: "number" })}
          </div>
          {formError && (
            <p role="alert" className="text-sm font-semibold text-burg">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="awa-btn bg-paper px-4 py-2 font-label text-sm font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="awa-btn bg-burg px-4 py-2 font-label text-sm font-semibold text-pink"
            >
              Create season
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
