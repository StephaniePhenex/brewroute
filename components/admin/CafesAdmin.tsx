"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AdminMapClient } from "@/components/admin/AdminMapClient";
import { AdminMasthead } from "@/components/admin/AdminMasthead";
import { CafeForm } from "@/components/admin/CafeForm";
import { CafeTable } from "@/components/admin/CafeTable";
import type {
  AdminActions,
  AdminSeason,
  CafeInput,
  CafeLifecycleResult,
  ToastMessage,
} from "@/components/admin/contracts";
import { clickToCoords, type Coords } from "@/components/admin/coords";
import { NewSeasonModal } from "@/components/admin/NewSeasonModal";
import { PENDING_ADMIN_ACTIONS } from "@/components/admin/pendingActions";
import { SeasonBadge } from "@/components/admin/SeasonBadge";
import { SeasonRows } from "@/components/admin/SeasonRows";
import { Toast } from "@/components/admin/Toast";
import { collectTags, liveCafes } from "@/lib/exploreUtils";
import type { Cafe } from "@/lib/types/explore";

export interface CafesAdminProps {
  /** Every season, DRAFT included, newest first. */
  seasons: AdminSeason[];
  /** From `?season=<id>` (lib/queries/admin managedSeasonId). */
  managedSeasonId: string | null;
  /** Every café in the managed season, retired ones included. */
  cafes: Cafe[];
  /** Defaults to PENDING_ADMIN_ACTIONS until Partner A's actions land. */
  actions?: AdminActions;
}

const SECTION_LABEL =
  "font-label text-xs font-bold tracking-[0.18em] text-burg";

const manageHref = (seasonId: string) =>
  `/admin/cafes?season=${encodeURIComponent(seasonId)}`;

/** CAFÉS tab: season rows, new-season modal, map, café form and table. */
export function CafesAdmin({
  seasons: initialSeasons,
  managedSeasonId,
  cafes: initialCafes,
  actions = PENDING_ADMIN_ACTIONS,
}: CafesAdminProps) {
  const router = useRouter();
  // Seeded from the server render; each action result is applied locally.
  // The page keys this component by the managed season, so switching
  // ?season= starts fresh.
  const [seasons, setSeasons] = useState(initialSeasons);
  const [cafes, setCafes] = useState(initialCafes);
  const [selectedCafeId, setSelectedCafeId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Coords | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pendingSeasonId, setPendingSeasonId] = useState<string | null>(null);
  const [pendingCafeId, setPendingCafeId] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const managed = seasons.find((s) => s.id === managedSeasonId) ?? null;
  const live = liveCafes(cafes);
  const selectedCafe = live.find((c) => c.id === selectedCafeId) ?? null;

  function upsertCafe(cafe: Cafe) {
    setCafes((list) =>
      list.some((c) => c.id === cafe.id)
        ? list.map((c) => (c.id === cafe.id ? cafe : c))
        : [...list, cafe]
    );
  }

  async function setActive(seasonId: string) {
    setPendingSeasonId(seasonId);
    const result = await actions.setActiveSeason(seasonId);
    setPendingSeasonId(null);
    if (result.status !== 200) {
      setToast({ status: result.status, message: result.formError });
      return;
    }
    // ADR-2: the previous ACTIVE season was archived in the same transaction.
    setSeasons((list) =>
      list.map((s) =>
        s.id === seasonId
          ? { ...result.season, status: "ACTIVE" }
          : s.status === "ACTIVE"
            ? { ...s, status: "ARCHIVED" }
            : s
      )
    );
    setToast({
      status: 200,
      message: `${result.season.name} is now the active season.`,
    });
  }

  function seasonCreated(season: AdminSeason) {
    setSeasons((list) => [season, ...list]);
    setToast({ status: 201, message: `${season.name} created as a draft.` });
    router.push(manageHref(season.id));
  }

  async function lifecycle(
    cafeId: string,
    run: (id: string) => Promise<CafeLifecycleResult>,
    done: (cafe: Cafe) => string
  ) {
    setPendingCafeId(cafeId);
    const result = await run(cafeId);
    setPendingCafeId(null);
    if (result.status !== 200) {
      setToast({ status: result.status, message: result.formError });
      return;
    }
    upsertCafe(result.cafe);
    if (result.cafe.deletedAt !== null && selectedCafeId === cafeId) {
      setSelectedCafeId(null);
    }
    setToast({ status: 200, message: done(result.cafe) });
  }

  return (
    <>
      <AdminMasthead active="CAFÉS" curatedStops={live.length} />
      <main className="flex flex-col gap-10 bg-paper px-6 pb-20 pt-10 md:px-12">
        <section aria-label="Seasons" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={SECTION_LABEL}>SEASONAL THEMES</p>
            <NewSeasonModal
              onCreate={actions.createSeason}
              onCreated={seasonCreated}
            />
          </div>
          <SeasonRows
            seasons={seasons}
            managedSeasonId={managed?.id ?? null}
            onSetActive={setActive}
            onManage={(id) => router.push(manageHref(id))}
            pendingSeasonId={pendingSeasonId}
          />
        </section>

        {managed && (
          <section aria-label="Cafés" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-bold text-burg">
                Managing {managed.name}
              </h2>
              <SeasonBadge status={managed.status} />
            </div>
            <div className="grid gap-7 lg:grid-cols-[3fr_2fr]">
              <div className="flex flex-col gap-4">
                <div className="h-[420px]">
                  <AdminMapClient
                    pins={live.map((cafe, index) => ({ cafe, index }))}
                    selectedCafeId={selectedCafe?.id ?? null}
                    draft={draft}
                    onMapClick={(latlng) => setDraft(clickToCoords(latlng))}
                    onSelectCafe={(id) => {
                      setSelectedCafeId(id);
                      setDraft(null);
                    }}
                  />
                </div>
                <CafeTable
                  cafes={cafes}
                  selectedCafeId={selectedCafe?.id ?? null}
                  onSelect={(id) => {
                    setSelectedCafeId(id);
                    setDraft(null);
                  }}
                  onRemove={(id) =>
                    lifecycle(
                      id,
                      actions.softDeleteCafe,
                      (c) => `${c.name} removed. Its reviews stay archived.`
                    )
                  }
                  onRestore={(id) =>
                    lifecycle(
                      id,
                      actions.restoreCafe,
                      (c) => `${c.name} restored.`
                    )
                  }
                  pendingCafeId={pendingCafeId}
                />
              </div>
              <CafeForm
                cafe={selectedCafe}
                draftCoords={draft}
                availableTags={collectTags(cafes)}
                onCreate={(input: CafeInput) =>
                  actions.createCafe(managed.id, input)
                }
                onUpdate={actions.updateCafe}
                onSaved={(cafe) => {
                  upsertCafe(cafe);
                  if (!selectedCafe) setDraft(null);
                }}
                onToast={setToast}
                onCancelEdit={() => setSelectedCafeId(null)}
              />
            </div>
          </section>
        )}
      </main>
      <div className="h-3 bg-burg" />
      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
