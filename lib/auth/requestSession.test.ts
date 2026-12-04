// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = vi.fn<() => Promise<{ userId: string | null }>>();
const currentUser = vi.fn(async () => ({
  firstName: "Wren",
  lastName: "Ito",
  username: null,
}));
vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }));

const rpc = vi.fn();
const createServerSupabaseClient = vi.fn(() => ({ rpc }));
const createAdminSupabaseClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient,
  createAdminSupabaseClient,
}));

const { getRequestExplorerSession } = await import("./requestSession");

const ROW = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  display_name: "Wren Ito",
  role: "USER",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getRequestExplorerSession", () => {
  it("returns null when signed out, without building a Supabase client", async () => {
    auth.mockResolvedValue({ userId: null });

    expect(await getRequestExplorerSession()).toBeNull();
    expect(createServerSupabaseClient).not.toHaveBeenCalled();
    expect(currentUser).not.toHaveBeenCalled();
  });

  it("returns the database user (users.id uuid, not the Clerk id)", async () => {
    auth.mockResolvedValue({ userId: "user_2abc" });
    rpc.mockResolvedValue({ data: [ROW], error: null });

    expect(await getRequestExplorerSession()).toEqual({
      userId: ROW.id,
      displayName: "Wren Ito",
      role: "USER",
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("ensure_current_user", {});
    expect(currentUser).not.toHaveBeenCalled();
  });

  it("provisions the row with the Clerk name on first sign-in", async () => {
    auth.mockResolvedValue({ userId: "user_2abc" });
    rpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [ROW], error: null });

    expect((await getRequestExplorerSession())?.userId).toBe(ROW.id);
    expect(rpc.mock.calls).toEqual([
      ["ensure_current_user", {}],
      ["ensure_current_user", { p_display_name: "Wren Ito" }],
    ]);
  });

  it("uses the user-scoped client, never the service-role client", async () => {
    auth.mockResolvedValue({ userId: "user_2abc" });
    rpc.mockResolvedValue({ data: [ROW], error: null });

    await getRequestExplorerSession();

    expect(createServerSupabaseClient).toHaveBeenCalledOnce();
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });
});
