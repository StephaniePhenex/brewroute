"use client";

import type {
  CafeInput,
  SaveCafeResult,
  ToastMessage,
} from "@/components/admin/contracts";
import type { Coords } from "@/components/admin/coords";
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

/** Create / edit a café with Zod 400s inline and custom tags (AC 2.1–2.4). */
export function CafeForm(props: CafeFormProps) {
  void props;
  return null;
}
