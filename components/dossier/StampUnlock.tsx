"use client";

import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/components/dossier/usePrefersReducedMotion";

export interface StampTone {
  fill: string;
  ink: string;
}

export interface StampUnlockProps {
  cafeName: string;
  tone: StampTone;
}

/**
 * First check-in confirmation (AC 5.3 / AC 5.4): the postmark mounts in
 * grayscale and eases into the café's pastel over 500ms. Under reduced motion
 * it renders unlocked with no transition or stamp animation.
 */
export function StampUnlock({ cafeName, tone }: StampUnlockProps) {
  const reduce = usePrefersReducedMotion();
  const [painted, setPainted] = useState(false);
  const unlocked = reduce || painted;

  useEffect(() => {
    if (reduce) return;
    // Wait one frame so the grayscale state is painted before transitioning.
    const frame = requestAnimationFrame(() => setPainted(true));
    return () => cancelAnimationFrame(frame);
  }, [reduce]);

  return (
    <div
      role="status"
      data-testid="stamp-unlock"
      data-state={unlocked ? "unlocked" : "locked"}
      data-motion={reduce ? "reduced" : "full"}
      className={`flex flex-col items-center gap-3 rounded-card border-2 border-ink p-6 text-center shadow-hard ${
        unlocked ? "grayscale-0" : "grayscale-[0.95]"
      } ${reduce ? "transition-none" : "transition-[filter] duration-500 ease-in-out"}`}
      style={{ backgroundColor: tone.fill, color: tone.ink }}
    >
      <span
        className={`inline-block -rotate-[4deg] rounded-badge border-4 border-double px-3 py-1 font-label text-sm font-bold tracking-[0.14em] mix-blend-multiply ${
          reduce ? "" : "animate-stamp-in"
        }`}
        style={{ borderColor: tone.ink }}
      >
        ✓ STAMPED
      </span>
      <p className="font-display text-lg font-bold leading-tight">
        {cafeName} is stamped!
      </p>
      <p className="text-sm">
        Its colours are unlocked across your street, map, and passport.
      </p>
    </div>
  );
}
