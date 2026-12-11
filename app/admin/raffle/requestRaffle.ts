// Raffle actions for the current request (Issue #12), used by the "use
// server" wrappers in ./actions.ts and the page.
import "server-only";
import type { RaffleActions } from "@/app/admin/raffle/raffleActions";

export function getRequestRaffleActions(): RaffleActions {
  throw new Error("not implemented");
}
