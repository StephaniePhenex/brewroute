import Link from "next/link";
import { BrandLockup } from "@/components/masthead/BrandLockup";
import { RoleSwitch } from "@/components/masthead/RoleSwitch";

const TABS = [
  { label: "STREETSCAPE", href: "/admin" },
  { label: "CAFÉS", href: "/admin/cafes" },
  { label: "RAFFLE", href: "/admin/raffle" },
] as const;

export type AdminTab = (typeof TABS)[number]["label"];

export interface AdminMastheadProps {
  active: AdminTab;
  /** Live cafés in the season on screen. */
  curatedStops: number;
}

/** Organizer masthead: `STREETSCAPE • CAFÉS • RAFFLE` (Design §3). */
export function AdminMasthead({ active, curatedStops }: AdminMastheadProps) {
  return (
    <header className="relative flex min-h-[150px] flex-col items-center justify-center gap-3 bg-pink px-6 py-6 md:px-12">
      <BrandLockup />

      <nav aria-label="Organizer sections">
        <ul className="flex items-center gap-1 font-label text-[13px] font-semibold tracking-[0.18em] text-burg">
          {TABS.map((tab, i) => (
            <li key={tab.label} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden="true">•</span>}
              <Link
                href={tab.href}
                aria-current={tab.label === active ? "page" : undefined}
                className={`rounded-full px-3 py-1 transition-colors ${
                  tab.label === active
                    ? "bg-burg text-pink"
                    : "hover:bg-burg/10"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-col items-center gap-2 md:absolute md:right-12 md:top-6 md:items-end">
        <RoleSwitch current="ORGANIZER" />
        <p className="font-label text-base font-bold tracking-[0.12em] text-burg">
          {curatedStops} CURATED STOPS
        </p>
      </div>
    </header>
  );
}
