"use client";

export interface StampTone {
  fill: string;
  ink: string;
}

export interface StampUnlockProps {
  cafeName: string;
  tone: StampTone;
}

export function StampUnlock(_props: StampUnlockProps): React.ReactNode {
  return null;
}
