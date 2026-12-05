// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = vi.fn<
  () => Promise<{
    userId: string | null;
    sessionClaims?: Record<string, unknown>;
  }>
>();
const currentUser = vi.fn(async () => ({
  firstName: "Ada",
  lastName: "Organizer",
  username: null,
}));
vi.mock("@clerk/nextjs/server", () => ({ auth, currentUser }));

const SEASON_ID = "11111111-2222-4333-8444-555555555555";
const SEASON_ROW = {
  id: SEASON_ID,
  name: "Autumn Crawl",
  theme: "",
  status: "DRAFT",
  min_checkins: 3,
  winner_count: 2,
  public_seed: "AUTUMN-CRAWL-2026",
  raffle_drawn_at: null,
  winners: null,
};

const rpc = vi.fn();
const inserted: unknown[] = [];
const from = vi.fn(() => {
  const builder = {
    insert: (row: unknown) => (inserted.push(row), builder),
    select: () => builder,
    single: async () => ({ data: SEASON_ROW, error: null }),
  };
  return builder;
});
const createServerSupabaseClient = vi.fn(() => ({ rpc, from }));
const createAdminSupabaseClient = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient,
  createAdminSupabaseClient,
}));

const { getRequestOrganizerActions } = await import("./requestOrganizer");

const INPUT = {
  name: "Autumn Crawl",
  theme: "",
  minCheckins: 3,
  winnerCount: 2,
};

const userRow = (role: "USER" | "ADMIN") => ({
  data: [
    { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", display_name: "Ada", role },
  ],
  error: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  inserted.length = 0;
});

describe("getRequestOrganizerActions", () => {
  it("answers 403 to a signed-out caller without building a Supabase client", async () => {
    auth.mockResolvedValue({ userId: null });

    expect(
      await getRequestOrganizerActions().createSeason(INPUT)
    ).toMatchObject({ status: 403 });
    expect(createServerSupabaseClient).not.toHaveBeenCalled();
  });

  it("trusts users.role, not Clerk's app_role claim", async () => {
    auth.mockResolvedValue({
      userId: "user_2abc",
      sessionClaims: { app_role: "ADMIN" },
    });
    rpc.mockResolvedValue(userRow("USER"));

    expect(
      await getRequestOrganizerActions().createSeason(INPUT)
    ).toMatchObject({ status: 403 });
    expect(rpc).toHaveBeenCalledWith("ensure_current_user", {});
    expect(inserted).toEqual([]);
  });

  it("lets a users.role ADMIN create a season with one user-scoped client", async () => {
    auth.mockResolvedValue({ userId: "user_2abc" });
    rpc.mockResolvedValue(userRow("ADMIN"));

    const result = await getRequestOrganizerActions().createSeason(INPUT);

    expect(result).toMatchObject({
      status: 201,
      season: { id: SEASON_ID, status: "DRAFT" },
    });
    expect(inserted).toEqual([
      {
        name: "Autumn Crawl",
        theme: "",
        min_checkins: 3,
        winner_count: 2,
        public_seed: expect.stringMatching(/^AUTUMN-CRAWL-\d{4}$/),
      },
    ]);
    expect(createServerSupabaseClient).toHaveBeenCalledOnce();
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("provisions a first-time organizer row with the Clerk name", async () => {
    auth.mockResolvedValue({ userId: "user_2abc" });
    rpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce(userRow("USER"));

    await getRequestOrganizerActions().createSeason(INPUT);

    expect(rpc.mock.calls).toEqual([
      ["ensure_current_user", {}],
      ["ensure_current_user", { p_display_name: "Ada Organizer" }],
    ]);
  });
});
