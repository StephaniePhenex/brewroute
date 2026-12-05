"use server";
// Organizer season Server Actions (Issue #9). Stub for the RED commit.
import type {
  CreateSeasonResult,
  SetActiveSeasonResult,
} from "@/lib/admin/organizer";
import type { NewSeasonInput } from "@/lib/validations/season";

export async function createSeason(
  _input: NewSeasonInput
): Promise<CreateSeasonResult> {
  throw new Error("Not implemented");
}

export async function setActiveSeason(
  _seasonId: string
): Promise<SetActiveSeasonResult> {
  throw new Error("Not implemented");
}
