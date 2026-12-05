"use server";
// Organizer café Server Actions (Issue #9, AC 2.2–2.7). The rules live in
// lib/admin/organizer.ts; these only bind them to the request and refresh
// cached pages (EXPLORE, STAMP, admin) after a successful write. Remove and
// Restore change deleted_at only; nothing is ever hard-deleted (ADR-3).
import { revalidatePath } from "next/cache";
import type {
  CafeLifecycleResult,
  SaveCafeResult,
} from "@/lib/admin/organizer";
import { getRequestOrganizerActions } from "@/lib/admin/requestOrganizer";
import type { CafeInput } from "@/lib/validations/cafe";

function refreshOn<T extends { status: number }>(ok: number, result: T): T {
  if (result.status === ok) revalidatePath("/", "layout");
  return result;
}

/** 201 on the managed season; 400 / 403 / 404 / 500. */
export async function createCafe(
  seasonId: string,
  input: CafeInput
): Promise<SaveCafeResult> {
  return refreshOn(
    201,
    await getRequestOrganizerActions().createCafe(seasonId, input)
  );
}

/** 200 for a live café; 400 (incl. retired) / 403 / 404 / 500. */
export async function updateCafe(
  cafeId: string,
  input: CafeInput
): Promise<SaveCafeResult> {
  return refreshOn(
    200,
    await getRequestOrganizerActions().updateCafe(cafeId, input)
  );
}

/** 200 with deleted_at set (idempotent); 403 / 404 / 500. */
export async function softDeleteCafe(
  cafeId: string
): Promise<CafeLifecycleResult> {
  return refreshOn(
    200,
    await getRequestOrganizerActions().softDeleteCafe(cafeId)
  );
}

/** 200 with deleted_at cleared (idempotent); 403 / 404 / 500. */
export async function restoreCafe(
  cafeId: string
): Promise<CafeLifecycleResult> {
  return refreshOn(200, await getRequestOrganizerActions().restoreCafe(cafeId));
}
