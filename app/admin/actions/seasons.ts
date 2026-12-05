"use server";
// Organizer season Server Actions (Issue #9, AC 1.1–1.6). The rules live in
// lib/admin/organizer.ts; these only bind them to the request and refresh
// cached pages after a successful write. Each returns its HTTP status in the
// body (docs/ARCHITECTURE.md §3).
import { revalidatePath } from "next/cache";
import type {
  CreateSeasonResult,
  SetActiveSeasonResult,
} from "@/lib/admin/organizer";
import { getRequestOrganizerActions } from "@/lib/admin/requestOrganizer";
import type { NewSeasonInput } from "@/lib/validations/season";

/** 201 DRAFT season with the default seed; 400 / 403 / 500. */
export async function createSeason(
  input: NewSeasonInput
): Promise<CreateSeasonResult> {
  const result = await getRequestOrganizerActions().createSeason(input);
  if (result.status === 201) revalidatePath("/", "layout");
  return result;
}

/** 200 after activate_season (previous ACTIVE archived); 403 / 404 / 500. */
export async function setActiveSeason(
  seasonId: string
): Promise<SetActiveSeasonResult> {
  const result = await getRequestOrganizerActions().setActiveSeason(seasonId);
  if (result.status === 200) revalidatePath("/", "layout");
  return result;
}
