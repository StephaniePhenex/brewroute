import Link from "next/link";
import { signInLocation } from "@/lib/auth/rbac";
import { BrandLockup } from "@/components/masthead/BrandLockup";
import { RoleSwitch } from "@/components/masthead/RoleSwitch";

const TABS = [
  { label: "EXPLORE", href: "/" },
  { label: "STAMP", href: "/stamp" },
  { label: "CONCIERGE", href: "/concierge" },
] as const;

type Tab = (typeof TABS)[number]["label"];

export interface MastheadProps {
  active: Tab;
  /** `"X/Y STAMPS"` or `"SIGNED OUT"`. */
  counter: string;
  /** Present while signed in: shows Sign out (AC 6.5); otherwise Sign in. */
  onSignOut?: () => void;
  signingOut?: boolean;
  signOutError?: string | null;
  /**
   * Session role is ADMIN. Only shows the link to /admin; /admin still gates
   * on users.role server-side (ADR-1), so this is navigation, not security.
   */
  isAdmin?: boolean;
}

export function Masthead({
  active,
  counter,
  onSignOut,
  signingOut = false,
  signOutError = null,
  isAdmin = false,
}: MastheadProps) {
  // A signed-out visitor has no role, whatever the caller passes.
  const showOrganizerLink = isAdmin && Boolean(onSignOut);
  return (
    <header className="relative flex min-h-[150px] flex-col items-center justify-center gap-3 bg-pink px-6 py-6 md:px-12">
      <BrandLockup />

      <nav aria-label="Explorer sections">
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
        {showOrganizerLink && <RoleSwitch current="EXPLORER" />}
        <p className="font-label text-base font-bold tracking-[0.12em] text-burg">
          {counter}
        </p>
        {onSignOut ? (
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg"
          >
            Sign out
          </button>
        ) : (
          <Link
            href={signInLocation("/")}
            className="awa-btn bg-paper px-3 py-1 font-label text-xs font-semibold tracking-[0.12em] text-burg"
          >
            Sign in
          </Link>
        )}
        {signOutError && (
          <p
            role="alert"
            className="font-label text-xs font-semibold text-burg"
          >
            {signOutError}
          </p>
        )}
      </div>
    </header>
  );
}
