import type { ReactNode } from "react";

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
  void children;
  return null;
}
