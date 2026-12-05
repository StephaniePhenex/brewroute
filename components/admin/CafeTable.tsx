"use client";

import type { Cafe } from "@/lib/types/explore";

export interface CafeTableProps {
  /** Every café in the managed season, retired ones included. */
  cafes: Cafe[];
  selectedCafeId: string | null;
  onSelect: (cafeId: string) => void;
  /** Soft delete: sets `deleted_at` (AC 2.5). */
  onRemove: (cafeId: string) => void;
  /** Clears `deleted_at` (AC 2.7). */
  onRestore: (cafeId: string) => void;
  /** The café whose Remove / Restore is in flight. */
  pendingCafeId?: string | null;
}

export function CafeTable(props: CafeTableProps) {
  void props;
  return null;
}
