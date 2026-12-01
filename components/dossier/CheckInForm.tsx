"use client";

import type { SubmitReview } from "@/components/dossier/checkIn";
import type { StampTone } from "@/components/dossier/StampUnlock";

export interface CheckInFormProps {
  cafeId: string;
  cafeName: string;
  tone: StampTone;
  onSubmitReview: SubmitReview;
}

export function CheckInForm(_props: CheckInFormProps): React.ReactNode {
  return null;
}
