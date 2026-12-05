"use server";
// Organizer café Server Actions (Issue #9). Stub for the RED commit.
import type { CafeLifecycleResult, SaveCafeResult } from "@/lib/admin/organizer";
import type { CafeInput } from "@/lib/validations/cafe";

export async function createCafe(
  _seasonId: string,
  _input: CafeInput
): Promise<SaveCafeResult> {
  throw new Error("Not implemented");
}

export async function updateCafe(
  _cafeId: string,
  _input: CafeInput
): Promise<SaveCafeResult> {
  throw new Error("Not implemented");
}

export async function softDeleteCafe(
  _cafeId: string
): Promise<CafeLifecycleResult> {
  throw new Error("Not implemented");
}

export async function restoreCafe(_cafeId: string): Promise<CafeLifecycleResult> {
  throw new Error("Not implemented");
}
