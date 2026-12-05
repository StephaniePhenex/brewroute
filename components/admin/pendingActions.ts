// Placeholder organizer actions until Partner A's app/admin/actions land
// (Issue #9). Each one answers 500 with a plain message, so the UI can be
// exercised end to end without writing anything. Replace the default in
// CafesAdmin with the real Server Actions when they merge.
import type { AdminActions } from "@/components/admin/contracts";

export const ACTIONS_PENDING_MESSAGE =
  "Organizer actions aren't connected yet.";

const pending = async () => ({
  status: 500 as const,
  formError: ACTIONS_PENDING_MESSAGE,
});

export const PENDING_ADMIN_ACTIONS: AdminActions = {
  createSeason: pending,
  setActiveSeason: pending,
  createCafe: pending,
  updateCafe: pending,
  softDeleteCafe: pending,
  restoreCafe: pending,
};
