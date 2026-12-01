// RED stub (Issue #7): signature only; implemented in the next commit.
import "server-only";
import type { ExplorerSession } from "@/lib/types/explore";

export async function getRequestExplorerSession(): Promise<ExplorerSession | null> {
  throw new Error("not implemented");
}
