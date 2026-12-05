"use client";

import type {
  AdminSeason,
  CreateSeasonResult,
  NewSeasonInput,
} from "@/components/admin/contracts";

export interface NewSeasonModalProps {
  /** `createSeason`; its 400 field errors render inline (AC 1.3, 1.4). */
  onCreate: (input: NewSeasonInput) => Promise<CreateSeasonResult>;
  /** After a 201: select the new DRAFT as the managed season (AC 1.5). */
  onCreated: (season: AdminSeason) => void;
}

/** The `+ New seasonal theme` button and its modal (AC 1.2–1.5). */
export function NewSeasonModal(props: NewSeasonModalProps) {
  void props;
  return null;
}
