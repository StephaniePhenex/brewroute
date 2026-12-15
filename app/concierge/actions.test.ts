// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  planRoute: vi.fn(),
  client: { from: vi.fn() },
  createServerSupabaseClient: vi.fn(),
  getActiveSeasonId: vi.fn(),
  consumeConciergeRateLimit: vi.fn(),
  ensureUser: vi.fn(),
  supabaseEnsureUser: vi.fn(),
  getExplorerSession: vi.fn(),
  source: { listLiveCafes: vi.fn(), listReviews: vi.fn() },
  createSupabaseConciergeSource: vi.fn(),
  narrator: { narrate: vi.fn() },
  createClaudeNarrator: vi.fn(),
  Anthropic: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: mocks.currentUser,
}));
vi.mock("@/lib/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session")>()),
  supabaseEnsureUser: mocks.supabaseEnsureUser,
  getExplorerSession: mocks.getExplorerSession,
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
}));
vi.mock("@/lib/concierge/planRoute", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/concierge/planRoute")>()),
  planRoute: mocks.planRoute,
}));
vi.mock("@/lib/concierge/supabaseSource", () => ({
  getActiveSeasonId: mocks.getActiveSeasonId,
  consumeConciergeRateLimit: mocks.consumeConciergeRateLimit,
  createSupabaseConciergeSource: mocks.createSupabaseConciergeSource,
}));
vi.mock("@/lib/concierge/claudeNarrator", () => ({
  createClaudeNarrator: mocks.createClaudeNarrator,
}));
vi.mock("@anthropic-ai/sdk", () => ({ default: mocks.Anthropic }));

const { planRouteAction } = await import("./actions");

const OK = { status: 400, fieldErrors: { mode: "Choose Foot or Bike." } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  mocks.auth.mockResolvedValue({ userId: "user_123" });
  mocks.planRoute.mockResolvedValue(OK);
  mocks.createServerSupabaseClient.mockReturnValue(mocks.client);
  mocks.createSupabaseConciergeSource.mockReturnValue(mocks.source);
  mocks.createClaudeNarrator.mockReturnValue(mocks.narrator);
  mocks.getActiveSeasonId.mockResolvedValue("s1");
  mocks.supabaseEnsureUser.mockReturnValue(mocks.ensureUser);
  mocks.getExplorerSession.mockResolvedValue({
    userId: "u1",
    displayName: "Wren",
    role: "USER",
  });
  mocks.consumeConciergeRateLimit.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 0,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function depsFor(input: unknown = {}) {
  await planRouteAction(input);
  expect(mocks.planRoute).toHaveBeenCalledWith(input, expect.any(Object));
  return mocks.planRoute.mock.calls[0]![1];
}

describe("planRouteAction (AC 7.1–7.4 wiring)", () => {
  it("returns planRoute's result unchanged", async () => {
    expect(await planRouteAction({ mode: "car" })).toBe(OK);
  });

  it("reads the session from Clerk on the server", async () => {
    const deps = await depsFor();
    expect(await deps.isSignedIn()).toBe(true);
    mocks.auth.mockResolvedValue({ userId: null });
    expect(await deps.isSignedIn()).toBe(false);
  });

  it("builds the user-scoped Supabase client lazily, once", async () => {
    const deps = await depsFor();
    expect(mocks.createServerSupabaseClient).not.toHaveBeenCalled();
    expect(await deps.getActiveSeasonId()).toBe("s1");
    expect(deps.getSource()).toBe(mocks.source);
    expect(mocks.createServerSupabaseClient).toHaveBeenCalledTimes(1);
    expect(mocks.getActiveSeasonId).toHaveBeenCalledWith(mocks.client);
    expect(mocks.createSupabaseConciergeSource).toHaveBeenCalledWith(
      mocks.client
    );
  });

  it("plans without a narrator when ANTHROPIC_API_KEY is not set", async () => {
    const deps = await depsFor();
    expect(deps.narrator).toBeUndefined();
    expect(mocks.Anthropic).not.toHaveBeenCalled();
  });

  it("narrates with Claude when ANTHROPIC_API_KEY is set", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const deps = await depsFor();
    expect(mocks.Anthropic).toHaveBeenCalledTimes(1);
    // A stalled narration must give up well inside the serverless limit so
    // the deterministic route still comes back (narrative: null).
    expect(mocks.Anthropic).toHaveBeenCalledWith({
      apiKey: "test-key",
      timeout: 15_000,
      maxRetries: 1,
    });
    expect(mocks.createClaudeNarrator).toHaveBeenCalledTimes(1);
    expect(deps.narrator).toBe(mocks.narrator);
  });

  it("ensures the users row, then consumes the limit with the user's client (Issue #31)", async () => {
    const order: string[] = [];
    mocks.getExplorerSession.mockImplementation(async (sessionDeps) => {
      order.push("ensureUser");
      expect(await sessionDeps.getClerkUserId()).toBe("user_123");
      expect(sessionDeps.ensureUser).toBe(mocks.ensureUser);
      return { userId: "u1", displayName: "Wren", role: "USER" };
    });
    mocks.consumeConciergeRateLimit.mockImplementation(async () => {
      order.push("consume");
      return { allowed: false, retryAfterSeconds: 90 };
    });
    const deps = await depsFor();
    expect(await deps.consumeRateLimit()).toEqual({
      allowed: false,
      retryAfterSeconds: 90,
    });
    expect(order).toEqual(["ensureUser", "consume"]);
    expect(mocks.supabaseEnsureUser).toHaveBeenCalledWith(mocks.client);
    expect(mocks.consumeConciergeRateLimit).toHaveBeenCalledWith(mocks.client);
    expect(mocks.createServerSupabaseClient).toHaveBeenCalledTimes(1);
  });

  it("names a first-time explorer from Clerk when creating the users row", async () => {
    mocks.currentUser.mockResolvedValue({ firstName: "Wren", lastName: "Ito" });
    mocks.getExplorerSession.mockImplementation(async (sessionDeps) => {
      expect(await sessionDeps.getDisplayName()).toBe("Wren Ito");
      return { userId: "u1", displayName: "Wren Ito", role: "USER" };
    });
    const deps = await depsFor();
    await deps.consumeRateLimit();
    expect(mocks.getExplorerSession).toHaveBeenCalledTimes(1);
  });
});
