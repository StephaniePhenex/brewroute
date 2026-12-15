// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auth = vi.fn<() => Promise<{ userId: string | null }>>();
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
  status: "ACTIVE",
  min_checkins: 1,
  winner_count: 1,
  public_seed: "AUTUMN-CRAWL-2026",
  raffle_drawn_at: null,
  pool_snapshot: null,
  winners: null,
};

let role: "USER" | "ADMIN" = "ADMIN";
const rpc = vi.fn(async () => ({
  data: [
    { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", display_name: "Ada", role },
  ],
  error: null,
}));
function builder(rows: unknown[]) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "in", "order", "range", "update"]) {
    b[m] = () => b;
  }
  b.maybeSingle = async () => ({ data: SEASON_ROW, error: null });
  b.then = (resolve: (r: unknown) => unknown) =>
    resolve({ data: rows, error: null });
  return b;
}
const userClient = { rpc, from: vi.fn(() => builder([])) };
const serviceClient = { from: vi.fn(() => builder([{ id: SEASON_ID }])) };
const createServerSupabaseClient = vi.fn(() => userClient);
const createAdminSupabaseClient = vi.fn(() => serviceClient);
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient,
  createAdminSupabaseClient,
}));

const { getRequestRaffleActions } = await import("./requestRaffle");

beforeEach(() => {
  vi.clearAllMocks();
  role = "ADMIN";
  auth.mockResolvedValue({ userId: "user_123" });
});

describe("getRequestRaffleActions", () => {
  it("answers 403 to a signed-out caller without building any client", async () => {
    auth.mockResolvedValue({ userId: null });
    expect(await getRequestRaffleActions().runRaffle(SEASON_ID)).toMatchObject({
      status: 403,
    });
    expect(createServerSupabaseClient).not.toHaveBeenCalled();
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("answers 403 to a USER and never builds the service-role client", async () => {
    role = "USER";
    expect(await getRequestRaffleActions().runRaffle(SEASON_ID)).toMatchObject({
      status: 403,
    });
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("previews with the user-scoped client only", async () => {
    expect(
      await getRequestRaffleActions().previewRaffle(SEASON_ID)
    ).toMatchObject({ status: 200 });
    expect(createServerSupabaseClient).toHaveBeenCalledTimes(1);
    expect(createAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("uses the service-role client only for the ADMIN finalize write", async () => {
    await getRequestRaffleActions().runRaffle(SEASON_ID);
    expect(createAdminSupabaseClient).toHaveBeenCalledTimes(1);
    expect(serviceClient.from).toHaveBeenCalledTimes(1);
    expect(serviceClient.from).toHaveBeenCalledWith("seasons");
  });
});
