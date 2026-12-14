"use client";

import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ItineraryCard } from "@/app/concierge/ItineraryCard";
import { PlannerForm } from "@/app/concierge/PlannerForm";
import { StepLog } from "@/app/concierge/StepLog";
import { usePrefersReducedMotion } from "@/components/dossier/usePrefersReducedMotion";
import { Masthead } from "@/components/explore/Masthead";
import { PavementStrip } from "@/components/explore/PavementStrip";
import { STEP_INTERVAL_MS } from "@/lib/concierge/format";
import {
  DEFAULT_FLAVORS,
  DEFAULT_MODE,
  DEFAULT_MOODS,
  DEFAULT_TIME_BUDGET,
  type ConciergeFieldErrors,
  type ConciergeInput,
  type PlanRouteResult,
} from "@/lib/concierge/planRoute";
import type { ExplorerSession } from "@/lib/types/explore";

type Planned = Extract<PlanRouteResult, { status: 200 }>;

export interface ConciergeViewProps {
  /** Active season title, or null when none is running. */
  seasonName: string | null;
  /** `"X/Y STAMPS"` or `"SIGNED OUT"`. */
  counter: string;
  session: ExplorerSession | null;
  onPlan: (input: ConciergeInput) => Promise<PlanRouteResult>;
  /** Follows a 302 to sign-in; injectable for tests. */
  onRedirect?: (location: string) => void;
}

const FAILED = "The concierge couldn't plan a route. Please try again.";

function assignLocation(location: string) {
  window.location.assign(location);
}

export function ConciergeView({
  seasonName,
  counter,
  session,
  onPlan,
  onRedirect = assignLocation,
}: ConciergeViewProps) {
  const { signOut } = useClerk();
  const router = useRouter();
  const reduceMotion = usePrefersReducedMotion();
  const [input, setInput] = useState<ConciergeInput>({
    prompt: "",
    moods: [...DEFAULT_MOODS],
    flavors: [...DEFAULT_FLAVORS],
    timeBudget: DEFAULT_TIME_BUDGET,
    mode: DEFAULT_MODE,
  });
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ConciergeFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [planned, setPlanned] = useState<Planned | null>(null);
  const [revealed, setRevealed] = useState(0);

  const stepCount = planned?.steps.length ?? 0;
  const logDone = planned !== null && revealed >= stepCount;

  // Design §3: reveal one tool step every 650 ms.
  useEffect(() => {
    if (!planned || logDone) return;
    const timer = setInterval(
      () => setRevealed((n) => Math.min(n + 1, stepCount)),
      STEP_INTERVAL_MS
    );
    return () => clearInterval(timer);
  }, [planned, logDone, stepCount]);

  const plan = useCallback(async () => {
    setPending(true);
    setFieldErrors({});
    setFormError(null);
    setPlanned(null);
    try {
      const result = await onPlan(input);
      if (result.status === 302) {
        onRedirect(result.location);
      } else if (result.status === 400) {
        setFieldErrors(result.fieldErrors);
        setFormError(result.formError ?? null);
      } else if (result.status === 429 || result.status === 500) {
        setFormError(result.formError);
      } else {
        setPlanned(result);
        setRevealed(reduceMotion ? result.steps.length : 1);
      }
    } catch {
      setFormError(FAILED);
    } finally {
      setPending(false);
    }
  }, [input, onPlan, onRedirect, reduceMotion]);

  const handleSignOut = useCallback(async () => {
    await signOut();
    router.push("/");
  }, [router, signOut]);

  return (
    <div className="flex min-h-screen flex-col">
      <Masthead
        active="CONCIERGE"
        counter={counter}
        onSignOut={session ? handleSignOut : undefined}
        isAdmin={session?.role === "ADMIN"}
      />
      <PavementStrip />

      <main className="flex-1 bg-paper px-6 pb-20 pt-10 md:px-12">
        <div className="mb-8">
          <p className="font-label text-xs font-semibold tracking-[0.18em] text-muted">
            ROUTE & TASTING CONCIERGE
          </p>
          <h2 className="font-display text-3xl font-bold text-burg md:text-4xl">
            {seasonName ?? "No season is running right now"}
          </h2>
          <p className="font-serif text-lg italic text-muted">
            Tell us your mood and how long you have. We&apos;ll read the
            community notes and walk you between the best matches.
          </p>
        </div>

        <div className="grid items-start gap-[28px] lg:grid-cols-2">
          <PlannerForm
            value={input}
            onChange={setInput}
            onSubmit={plan}
            pending={pending}
            fieldErrors={fieldErrors}
          />

          <div className="flex flex-col gap-6">
            {formError && (
              <p
                role="alert"
                className="rounded-toast border-2 border-ink bg-rose p-4 font-label text-sm font-semibold text-burg"
              >
                {formError}
              </p>
            )}
            {planned && <StepLog steps={planned.steps} revealed={revealed} />}
            {planned && logDone && (
              <ItineraryCard
                itinerary={planned.itinerary}
                narrative={planned.narrative}
              />
            )}
          </div>
        </div>
      </main>

      <footer aria-hidden="true" className="h-3 bg-burg" />
    </div>
  );
}
