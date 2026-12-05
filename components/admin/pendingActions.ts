// Placeholder organizer actions until Partner A's app/admin/actions land
// (Issue #9). Each one answers 500 with a plain message, so the UI can be
// exercised end to end without writing anything. Replace the default in
// CafesAdmin with the real Server Actions when they merge.
import type { AdminActions } from "@/components/admin/contracts";

export const ACTIONS_PENDING_MESSAGE =
  "Organizer actions aren't connected yet.";

export const PENDING_ADMIN_ACTIONS: AdminActions = {
  createSeason: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
  setActiveSeason: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
  createCafe: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
  updateCafe: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
  softDeleteCafe: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
  restoreCafe: async () => {
    throw new Error("PENDING_ADMIN_ACTIONS: not implemented");
  },
};
