"use client";

import type { ToastMessage } from "@/components/admin/contracts";

export const TOAST_DURATION_MS = 3600;

export type ToastTone = "sage" | "slate" | "mustard" | "burg";

/** Design §4: 2xx sage, 3xx slate, 409 mustard, other 4xx/5xx burgundy. */
export function toastTone(status: number): ToastTone {
  void status;
  throw new Error("toastTone: not implemented");
}

export interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast(props: ToastProps) {
  void props;
  return null;
}
