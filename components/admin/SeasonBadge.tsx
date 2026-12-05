import type { SeasonStatus } from "@/lib/types/explore";

export interface SeasonBadgeProps {
  status: SeasonStatus;
}

/** AC 1.8: ACTIVE mustard, ARCHIVED slate, DRAFT paper. */
export function SeasonBadge({ status }: SeasonBadgeProps) {
  void status;
  return null;
}
