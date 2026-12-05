import type { SeasonStatus } from "@/lib/types/explore";

const TONE: Record<SeasonStatus, string> = {
  ACTIVE: "bg-mustard text-ink",
  ARCHIVED: "bg-slate text-paper",
  DRAFT: "bg-paper text-ink",
};

export interface SeasonBadgeProps {
  status: SeasonStatus;
}

/** AC 1.8: ACTIVE mustard, ARCHIVED slate, DRAFT paper. */
export function SeasonBadge({ status }: SeasonBadgeProps) {
  return (
    <span
      className={`inline-block rounded-full border-2 border-ink px-2 py-0.5 font-label text-[11px] font-bold tracking-[0.14em] ${TONE[status]}`}
    >
      {status}
    </span>
  );
}
