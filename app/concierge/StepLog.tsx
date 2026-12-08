import type { ConciergeStep } from "@/lib/concierge/planRoute";

export interface StepLogProps {
  steps: readonly ConciergeStep[];
  /** How many steps are visible; the parent reveals one every 650 ms. */
  revealed: number;
}

/** The live Space Mono tool-call log (AC 7.2). */
export function StepLog({ steps, revealed }: StepLogProps) {
  return (
    <div className="awa-card bg-ink text-paper">
      <p className="font-label text-xs font-semibold tracking-[0.18em] text-pink">
        CONCIERGE LOG
      </p>
      <ol
        role="log"
        aria-live="polite"
        aria-label="Concierge steps"
        className="mt-3 flex flex-col gap-2 font-mono text-sm"
      >
        {steps.slice(0, revealed).map((step, index) => (
          <li key={step.tool} className="flex flex-col">
            <span className="text-mustard">
              {index + 1}. {step.tool}()
            </span>
            <span className="text-paper/90">{step.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
