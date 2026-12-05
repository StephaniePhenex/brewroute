"use client";

import { useEffect } from "react";
import type { ToastMessage } from "@/components/admin/contracts";

export const TOAST_DURATION_MS = 3600;

export type ToastTone = "sage" | "slate" | "mustard" | "burg";

const TONE_CLASS: Record<ToastTone, string> = {
  sage: "bg-sage text-ink",
  slate: "bg-slate text-paper",
  mustard: "bg-mustard text-ink",
  burg: "bg-burg text-pink",
};

/** Design §4: 2xx sage, 3xx slate, 409 mustard, other 4xx/5xx burgundy. */
export function toastTone(status: number): ToastTone {
  if (status >= 200 && status < 300) return "sage";
  if (status >= 300 && status < 400) return "slate";
  if (status === 409) return "mustard";
  return "burg";
}

export interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  // A new toast object restarts the 3.6 s timer.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-6 z-[1100] max-w-sm"
    >
      {toast && (
        <div className="flex items-stretch overflow-hidden rounded-toast border-2 border-ink bg-paper shadow-hard">
          <span
            data-testid="toast-status"
            className={`flex items-center px-3 font-mono text-sm font-bold ${TONE_CLASS[toastTone(toast.status)]}`}
          >
            {toast.status}
          </span>
          <span className="px-4 py-3 text-sm text-ink">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
