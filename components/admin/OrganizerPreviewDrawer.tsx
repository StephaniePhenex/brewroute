"use client";

import type { ExploreStop } from "@/components/explore/types";

export interface OrganizerPreviewDrawerProps {
  stop: ExploreStop;
  onClose: () => void;
}

/** Read-only café dossier for organizers: no check-in form (AC 2.10). */
export function OrganizerPreviewDrawer(props: OrganizerPreviewDrawerProps) {
  void props;
  return null;
}
