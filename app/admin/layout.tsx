import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getRequestExplorerSession } from "@/lib/auth/requestSession";
import { signInLocation } from "@/lib/auth/rbac";

// Role comes from users.role per request, so nothing here is prerendered.
export const dynamic = "force-dynamic";

/**
 * Server-side ADMIN gate for /admin/* (ADR-1, AC 1.1). The middleware is the
 * first gate; this one reads users.role from the database, so a stale
 * `app_role` claim never shows organizer pages.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getRequestExplorerSession();
  // Signed out is a sign-in redirect first, never a 403.
  if (!session) redirect(signInLocation("/admin"));

  if (session.role !== "ADMIN") {
    // A09: record the denial without the user's id or name.
    console.warn("[admin] 403 Forbidden: non-ADMIN session on /admin");
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-pink px-6 text-center">
        <h1 className="font-display text-4xl font-bold text-burg">
          403 Forbidden
        </h1>
        <p className="max-w-md font-serif text-lg italic text-ink">
          The organizer desk is for organizers only.
        </p>
        <Link
          href="/"
          className="awa-btn bg-paper px-4 py-2 font-label text-sm font-semibold tracking-[0.12em] text-burg"
        >
          Back to EXPLORE
        </Link>
      </main>
    );
  }

  return <>{children}</>;
}
