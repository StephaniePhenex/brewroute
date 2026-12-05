"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import type {
  CafeField,
  CafeFieldErrors,
  CafeInput,
  SaveCafeResult,
  ToastMessage,
} from "@/components/admin/contracts";
import {
  formatCoord,
  parseCoord,
  type Coords,
} from "@/components/admin/coords";
import type { Cafe } from "@/lib/types/explore";

export interface CafeFormProps {
  /** A café picked on the map or in the table: edit mode (AC 2.1). */
  cafe: Cafe | null;
  /** The latest map click, already rounded to 4 decimals (AC 2.1). */
  draftCoords: Coords | null;
  /** Tags already used this season, offered as toggles. */
  availableTags: string[];
  onCreate: (input: CafeInput) => Promise<SaveCafeResult>;
  onUpdate: (cafeId: string, input: CafeInput) => Promise<SaveCafeResult>;
  onSaved: (cafe: Cafe) => void;
  onToast: (toast: ToastMessage) => void;
  /** Leaves edit mode for a blank create form. */
  onCancelEdit: () => void;
}

interface FormValues {
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  tags: string[];
}

const INPUT =
  "w-full rounded-slot border-2 border-ink bg-paper px-3 py-2 text-ink aria-[invalid=true]:border-burg";
const LABEL = "font-label text-xs font-bold tracking-[0.14em] text-burg";

function valuesFor(cafe: Cafe | null, coords: Coords | null): FormValues {
  if (cafe) {
    return {
      name: cafe.name,
      address: cafe.address,
      latitude: formatCoord(cafe.latitude),
      longitude: formatCoord(cafe.longitude),
      tags: [...cafe.tags],
    };
  }
  return {
    name: "",
    address: "",
    latitude: coords ? formatCoord(coords.latitude) : "",
    longitude: coords ? formatCoord(coords.longitude) : "",
    tags: [],
  };
}

/** Create / edit a café with Zod 400s inline and custom tags (AC 2.1–2.4). */
export function CafeForm({
  cafe,
  draftCoords,
  availableTags,
  onCreate,
  onUpdate,
  onSaved,
  onToast,
  onCancelEdit,
}: CafeFormProps) {
  const id = useId();
  const [values, setValues] = useState(() => valuesFor(cafe, draftCoords));
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [fieldErrors, setFieldErrors] = useState<CafeFieldErrors>({});
  const [pending, setPending] = useState(false);

  // Picking another café, or clicking the map, resets the matching fields.
  const [shownCafe, setShownCafe] = useState(cafe);
  const [shownCoords, setShownCoords] = useState(draftCoords);
  if (cafe !== shownCafe) {
    setShownCafe(cafe);
    setValues(valuesFor(cafe, draftCoords));
    setFieldErrors({});
  }
  if (draftCoords !== shownCoords) {
    setShownCoords(draftCoords);
    if (draftCoords) {
      setValues((v) => ({
        ...v,
        latitude: formatCoord(draftCoords.latitude),
        longitude: formatCoord(draftCoords.longitude),
      }));
    }
  }

  const tagOptions = [
    ...new Set([...availableTags, ...customTags, ...values.tags]),
  ];

  function toggleTag(tag: string) {
    setValues((v) => ({
      ...v,
      tags: v.tags.includes(tag)
        ? v.tags.filter((t) => t !== tag)
        : [...v.tags, tag],
    }));
  }

  /** AC 2.4: adds and selects; an existing tag is only selected. */
  function addTag() {
    const tag = newTag.trim();
    setNewTag("");
    if (!tag) return;
    if (!tagOptions.includes(tag)) setCustomTags((t) => [...t, tag]);
    setValues((v) =>
      v.tags.includes(tag) ? v : { ...v, tags: [...v.tags, tag] }
    );
  }

  function onNewTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addTag();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    // An empty or out-of-range coordinate goes as NaN: the action's Zod
    // schema owns the message (AC 2.2).
    const input: CafeInput = {
      name: values.name,
      address: values.address,
      latitude: parseCoord(values.latitude, "latitude") ?? Number.NaN,
      longitude: parseCoord(values.longitude, "longitude") ?? Number.NaN,
      tags: values.tags,
    };
    const result = cafe
      ? await onUpdate(cafe.id, input)
      : await onCreate(input);
    setPending(false);

    if ("cafe" in result) {
      setFieldErrors({});
      onToast({
        status: result.status,
        message:
          result.status === 201
            ? `${result.cafe.name} added.`
            : `${result.cafe.name} saved.`,
      });
      if (result.status === 201) {
        setValues(valuesFor(null, null));
        setCustomTags([]);
      }
      onSaved(result.cafe);
    } else if (result.status === 400) {
      setFieldErrors(result.fieldErrors);
      onToast({
        status: 400,
        message: result.formError ?? "Fix the highlighted fields.",
      });
    } else {
      onToast({ status: result.status, message: result.formError });
    }
  }

  function textField(key: Exclude<CafeField, "tags">, label: string) {
    const error = fieldErrors[key];
    const inputId = `${id}-${key}`;
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className={LABEL}>
          {label}
        </label>
        <input
          id={inputId}
          type="text"
          inputMode={
            key === "latitude" || key === "longitude" ? "decimal" : undefined
          }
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
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 rounded-card border-2 border-ink bg-paper p-5 shadow-hard"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-xl font-bold text-burg">
          {cafe ? "Edit café" : "Add a café"}
        </h3>
        {cafe && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold text-ink"
          >
            Cancel edit
          </button>
        )}
      </div>
      {textField("name", "Name")}
      {textField("address", "Address")}
      <div className="grid grid-cols-2 gap-3">
        {textField("latitude", "Latitude")}
        {textField("longitude", "Longitude")}
      </div>
      {!cafe && !values.latitude && (
        <p className="text-xs text-muted">
          Click the map to drop a pin and fill the coordinates.
        </p>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className={`${LABEL} mb-2`}>Tags</legend>
        <div className="flex flex-wrap gap-2">
          {tagOptions.map((tag) => {
            const on = values.tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => toggleTag(tag)}
                className={`rounded-full border-2 border-ink px-3 py-1 text-xs font-semibold ${
                  on ? "bg-burg text-pink" : "bg-paper text-ink"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <div className="flex items-end gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor={`${id}-new-tag`} className={LABEL}>
              New tag
            </label>
            <input
              id={`${id}-new-tag`}
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={onNewTagKey}
              className={INPUT}
            />
          </div>
          <button
            type="button"
            aria-label="Add tag"
            onClick={addTag}
            className="awa-btn h-10 w-10 bg-mustard font-bold text-ink"
          >
            +
          </button>
        </div>
        {fieldErrors.tags && (
          <p className="text-xs font-semibold text-burg">{fieldErrors.tags}</p>
        )}
      </fieldset>

      <button
        type="submit"
        disabled={pending}
        className="awa-btn self-start bg-burg px-5 py-2 font-label text-sm font-semibold tracking-[0.12em] text-pink"
      >
        Save café
      </button>
    </form>
  );
}
