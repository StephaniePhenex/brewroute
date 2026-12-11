"use server";
// Raffle Server Actions (Issue #12). Rules live in ./raffleActions.ts.
import type { RaffleConfigInput } from "@/app/admin/raffle/config";
import type {
  PreviewRaffleResult,
  RunRaffleResult,
  UpdateRaffleConfigResult,
  VerifyRaffleResult,
} from "@/app/admin/raffle/raffleActions";

export async function previewRaffle(
  _seasonId: string
): Promise<PreviewRaffleResult> {
  throw new Error("not implemented");
}

export async function runRaffle(_seasonId: string): Promise<RunRaffleResult> {
  throw new Error("not implemented");
}

export async function verifyRaffle(
  _seasonId: string
): Promise<VerifyRaffleResult> {
  throw new Error("not implemented");
}

export async function updateRaffleConfig(
  _seasonId: string,
  _input: RaffleConfigInput
): Promise<UpdateRaffleConfigResult> {
  throw new Error("not implemented");
}
