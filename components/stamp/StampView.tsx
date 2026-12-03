"use client";

import type { StampData } from "@/lib/queries/reviews";
import type { ExplorerSession } from "@/lib/types/explore";

export interface StampViewProps {
  data: StampData;
  session: ExplorerSession | null;
  /** Follows a 302 to sign-in; defaults to a full-page navigation. */
  onRedirect?: (location: string) => void;
}

export function StampView(props: StampViewProps) {
  void props;
  return null;
}
