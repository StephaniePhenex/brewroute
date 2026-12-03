// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  deleteReview: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: vi.fn(async () => null),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => ({})),
}));
vi.mock("@/app/stamp/deleteReview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/stamp/deleteReview")>()),
  deleteReview: mocks.deleteReview,
}));

const { deleteReviewAction } = await import("./actions");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: "user_123" });
});

describe("deleteReviewAction", () => {
  it("passes the input to deleteReview with Clerk-backed deps", async () => {
    mocks.deleteReview.mockResolvedValue({ status: 403, formError: "no" });
    const input = { reviewId: "r" };
    await deleteReviewAction(input);

    expect(mocks.deleteReview).toHaveBeenCalledWith(input, expect.any(Object));
    const deps = mocks.deleteReview.mock.calls[0]![1];
    expect(await deps.isSignedIn()).toBe(true);
    mocks.auth.mockResolvedValue({ userId: null });
    expect(await deps.isSignedIn()).toBe(false);
  });

  it("revalidates STAMP and EXPLORE after a delete so stamps recompute (AC 6.3)", async () => {
    mocks.deleteReview.mockResolvedValue({
      status: 200,
      reviewId: "r",
      uniqueCafes: 1,
    });
    await deleteReviewAction({ reviewId: "r" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/stamp");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/");
  });

  it("does not revalidate when nothing was deleted", async () => {
    mocks.deleteReview.mockResolvedValue({ status: 403, formError: "no" });
    await deleteReviewAction({ reviewId: "r" });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
