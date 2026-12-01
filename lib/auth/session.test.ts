// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { DatabaseError } from "@/lib/reviews/createReview";
import {
  displayNameFromClerkUser,
  getExplorerSession,
  supabaseEnsureUser,
  type ExplorerSessionDeps,
} from "./session";

const ROW = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  display_name: "Wren",
  role: "USER" as const,
};

describe("displayNameFromClerkUser (decision 5)", () => {
  it.each([
    [{ firstName: "Wren", lastName: "Ito" }, "Wren Ito"],
    [{ firstName: "Wren", lastName: null }, "Wren"],
    [{ firstName: "  ", lastName: "Ito" }, "Ito"],
    [{ firstName: null, lastName: null, username: "wren_ito" }, "wren_ito"],
    [{}, "Explorer"],
    [null, "Explorer"],
  ])("%j → %s", (user, expected) => {
    expect(displayNameFromClerkUser(user)).toBe(expected);
  });
});

describe("getExplorerSession (decision 3)", () => {
  function deps(
    overrides: Partial<ExplorerSessionDeps> = {}
  ): ExplorerSessionDeps {
    return {
      getClerkUserId: vi.fn(async () => "user_123"),
      getDisplayName: vi.fn(async () => "Wren"),
      ensureUser: vi.fn(async () => ({
        userId: ROW.id,
        displayName: "Wren",
        role: "USER" as const,
      })),
      ...overrides,
    };
  }

  it("returns null when signed out, without touching the database", async () => {
    const d = deps({ getClerkUserId: vi.fn(async () => null) });
    expect(await getExplorerSession(d)).toBeNull();
    expect(d.ensureUser).not.toHaveBeenCalled();
  });

  it("returns the existing row and never calls Clerk's user API", async () => {
    const d = deps();
    expect(await getExplorerSession(d)).toEqual({
      userId: ROW.id,
      displayName: "Wren",
      role: "USER",
    });
    expect(d.ensureUser).toHaveBeenCalledExactlyOnceWith(null);
    expect(d.getDisplayName).not.toHaveBeenCalled();
  });

  it("on first sign-in fetches the name once and creates the row", async () => {
    const ensureUser = vi
      .fn<ExplorerSessionDeps["ensureUser"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        userId: ROW.id,
        displayName: "Wren Ito",
        role: "USER",
      });
    const d = deps({
      ensureUser,
      getDisplayName: vi.fn(async () => "Wren Ito"),
    });

    expect(await getExplorerSession(d)).toEqual({
      userId: ROW.id,
      displayName: "Wren Ito",
      role: "USER",
    });
    expect(ensureUser.mock.calls).toEqual([[null], ["Wren Ito"]]);
    expect(d.getDisplayName).toHaveBeenCalledOnce();
  });

  it("returns the role from the database, e.g. ADMIN", async () => {
    const d = deps({
      ensureUser: vi.fn(async () => ({
        userId: ROW.id,
        displayName: "Organizer",
        role: "ADMIN" as const,
      })),
    });
    expect((await getExplorerSession(d))?.role).toBe("ADMIN");
  });

  it("returns null if the row still doesn't exist after creating it", async () => {
    const d = deps({ ensureUser: vi.fn(async () => null) });
    expect(await getExplorerSession(d)).toBeNull();
  });
});

describe("supabaseEnsureUser", () => {
  function client(result: { data: unknown; error: unknown }) {
    const rpc = vi.fn(async () => result);
    return {
      rpc,
      client: { rpc } as unknown as Parameters<typeof supabaseEnsureUser>[0],
    };
  }

  it("calls ensure_current_user with the name and maps the row", async () => {
    const { rpc, client: c } = client({ data: [ROW], error: null });

    expect(await supabaseEnsureUser(c)("Wren")).toEqual({
      userId: ROW.id,
      displayName: "Wren",
      role: "USER",
    });
    expect(rpc).toHaveBeenCalledWith("ensure_current_user", {
      p_display_name: "Wren",
    });
  });

  it("omits the name argument when it is null", async () => {
    const { rpc, client: c } = client({ data: [], error: null });

    expect(await supabaseEnsureUser(c)(null)).toBeNull();
    expect(rpc).toHaveBeenCalledWith("ensure_current_user", {});
  });

  it("treats a null data payload as no row", async () => {
    const { client: c } = client({ data: null, error: null });
    expect(await supabaseEnsureUser(c)(null)).toBeNull();
  });

  it("throws a DatabaseError with the Postgres code", async () => {
    const { client: c } = client({
      data: null,
      error: { code: "42501", message: "a signed-in session is required" },
    });

    const error = await supabaseEnsureUser(c)("Wren").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DatabaseError);
    expect(error).toMatchObject({ code: "42501" });
  });
});
