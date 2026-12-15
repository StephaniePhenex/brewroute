"use server";
// Raffle Server Actions (Issue #12, AC 1.1, 3.2–3.8). The rules live in
// ./raffleActions.ts; these bind them to the request and refresh cached pages
// after a published draw or a saved config. Each returns its HTTP status in
// the body (docs/ARCHITECTURE.md §3).
import { revalidatePath } from "next/cache";
import type { RaffleConfigInput } from "@/app/admin/raffle/config";
import type {
  PreviewRaffleResult,
  RunRaffleResult,
  UpdateRaffleConfigResult,
  VerifyRaffleResult,
} from "@/app/admin/raffle/raffleActions";
import { getRequestRaffleActions } from "@/app/admin/raffle/requestRaffle";

/** 200 with the computed draw; writes nothing (AC 3.3). */
export async function previewRaffle(
  seasonId: string
): Promise<PreviewRaffleResult> {
  return getRequestRaffleActions().previewRaffle(seasonId);
}

/** 200 once published; 409 if already drawn (AC 3.5, 3.6). */
export async function runRaffle(seasonId: string): Promise<RunRaffleResult> {
  const result = await getRequestRaffleActions().runRaffle(seasonId);
  // The explorer raffle pill ("Raffle drawn {date}") reads the season too.
  if (result.status === 200) revalidatePath("/", "layout");
  return result;
}

/** 200 with ✓ / ✗ from replaying pool_snapshot (AC 3.8). */
export async function verifyRaffle(
  seasonId: string
): Promise<VerifyRaffleResult> {
  return getRequestRaffleActions().verifyRaffle(seasonId);
}

/** 200 while undrawn; 400 Zod; 409 once drawn (AC 3.2). */
export async function updateRaffleConfig(
  seasonId: string,
  input: RaffleConfigInput
): Promise<UpdateRaffleConfigResult> {
  const result = await getRequestRaffleActions().updateRaffleConfig(
    seasonId,
    input
  );
  if (result.status === 200) revalidatePath("/", "layout");
  return result;
}
