// Organizer action contracts (Issue #9). The admin UI codes against these
// names; the types themselves now come from Partner A's backend, so the UI
// and the real Server Actions (app/admin/actions/{seasons,cafes}.ts) share
// one definition instead of two copies that could drift:
//   - inputs and field-error keys: lib/validations/{season,cafe}.ts
//   - results and the action signatures: lib/admin/organizer.ts
//
// Like createReview, every action returns its HTTP status in the body
// instead of throwing or redirecting (docs/ARCHITECTURE.md §3).
import type { OrganizerActions } from "@/lib/admin/organizer";

export type { AdminSeason } from "@/lib/queries/admin";
export type {
  NewSeasonInput,
  SeasonField,
  SeasonFieldErrors,
} from "@/lib/validations/season";
export type {
  CafeField,
  CafeFieldErrors,
  CafeInput,
} from "@/lib/validations/cafe";
export type {
  CafeLifecycleResult,
  CreateSeasonResult,
  SaveCafeResult,
  SetActiveSeasonResult,
} from "@/lib/admin/organizer";

/** The six organizer actions the pages inject into the admin UI. */
export type AdminActions = OrganizerActions;

/** A toast's HTTP status block and message (Design §4). */
export interface ToastMessage {
  status: number;
  message: string;
}
