import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreatedReview, SubmitReview } from "@/components/dossier/checkIn";
import { mockReducedMotion } from "@/components/dossier/testUtils";
import {
  CafeDossierDrawer,
  type CafeDossierDrawerProps,
} from "@/components/explore/CafeDossierDrawer";
import type { ExploreStop } from "@/components/explore/types";
import { STORE_SKINS } from "@/components/storefront";
import { signInLocation } from "@/lib/auth/rbac";
import { MOCK_CAFES, MOCK_EXPLORER, MOCK_SEASON } from "@/lib/mocks/explore";

const ROSEHIP = MOCK_CAFES.find((c) => c.id === "cafe-rosehip")!;
const NOTE = "Velvety cortado and a slow jazz record on.";

const STOP: ExploreStop = {
  cafe: ROSEHIP,
  index: 1,
  stop: "02",
  stamped: false,
  visible: true,
  reviews: [],
  rating: null,
};

function created(firstStamp: boolean): CreatedReview {
  return {
    status: 201,
    firstStamp,
    uniqueCafes: 3,
    review: {
      id: "review-new",
      userId: MOCK_EXPLORER.userId,
      cafeId: ROSEHIP.id,
      seasonId: MOCK_SEASON.id,
      coffeeQuality: 4,
      ambiance: 5,
      workspaceFriendliness: 3,
      note: NOTE,
      createdAt: "2026-12-01T20:00:00.000Z",
      authorName: MOCK_EXPLORER.displayName,
    },
  };
}

function renderDrawer(props: Partial<CafeDossierDrawerProps> = {}) {
  const user = userEvent.setup();
  const onSubmitReview = vi.fn<SubmitReview>(async () => created(true));
  const onReviewCreated = vi.fn();
  render(
    <CafeDossierDrawer
      stop={STOP}
      onClose={vi.fn()}
      session={MOCK_EXPLORER}
      onSubmitReview={onSubmitReview}
      onReviewCreated={onReviewCreated}
      {...props}
    />
  );
  const dialog = screen.getByRole("dialog", { name: ROSEHIP.name });
  return { user, dialog, onSubmitReview, onReviewCreated };
}

async function checkIn(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement
) {
  const d = within(dialog);
  for (const name of ["Coffee quality", "Ambiance", "Workspace friendliness"]) {
    await user.click(
      within(d.getByRole("radiogroup", { name })).getByRole("radio", {
        name: "4",
      })
    );
  }
  await user.type(d.getByLabelText("Tasting note"), NOTE);
  await user.click(d.getByRole("button", { name: "Stamp this café" }));
}

beforeEach(() => {
  mockReducedMotion(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CafeDossierDrawer — check-in (Issue #7)", () => {
  it("drops the 'opening soon' placeholder", () => {
    const { dialog } = renderDrawer();
    expect(dialog).not.toHaveTextContent(/Check-ins are opening soon/);
  });

  it("asks signed-out visitors to sign in with Google and returns them to this café (AC 5.1)", () => {
    const { dialog, onSubmitReview } = renderDrawer({ session: null });
    const d = within(dialog);

    const cta = d.getByRole("link", { name: /sign in with google/i });
    expect(cta).toHaveAttribute("href", signInLocation(`/?cafe=${ROSEHIP.id}`));
    expect(d.queryByLabelText("Tasting note")).not.toBeInTheDocument();
    expect(
      d.queryByRole("button", { name: "Stamp this café" })
    ).not.toBeInTheDocument();
    expect(onSubmitReview).not.toHaveBeenCalled();
  });

  it("submits the check-in for this café when signed in (AC 5.3)", async () => {
    const { user, dialog, onSubmitReview } = renderDrawer();
    await checkIn(user, dialog);

    expect(onSubmitReview).toHaveBeenCalledWith({
      cafeId: ROSEHIP.id,
      coffeeQuality: 4,
      ambiance: 4,
      workspaceFriendliness: 4,
      note: NOTE,
    });
  });

  it("plays the stamp unlock in the café's skin and reports the new review (AC 5.4)", async () => {
    const { user, dialog, onReviewCreated } = renderDrawer();
    await checkIn(user, dialog);

    const stamp = await within(dialog).findByTestId("stamp-unlock");
    expect(stamp).toHaveStyle({ backgroundColor: STORE_SKINS[1]!.wall });
    expect(onReviewCreated).toHaveBeenCalledWith(created(true));
  });

  it("shows createReview validation errors inline and stays open (AC 5.2)", async () => {
    const { user, dialog, onReviewCreated } = renderDrawer({
      onSubmitReview: async () => ({
        status: 400,
        fieldErrors: { note: "Write at least 10 characters." },
      }),
    });
    await checkIn(user, dialog);

    const d = within(dialog);
    expect(await d.findByRole("alert")).toHaveTextContent(
      "Check the highlighted fields."
    );
    expect(d.getByLabelText("Tasting note")).toHaveAccessibleDescription(
      /Write at least 10 characters/
    );
    expect(onReviewCreated).not.toHaveBeenCalled();
  });

  it("shows a server failure inside the drawer without crashing", async () => {
    const { user, dialog } = renderDrawer({
      onSubmitReview: async () => ({
        status: 500,
        formError: "Something went wrong. Please try again.",
      }),
    });
    await checkIn(user, dialog);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again."
    );
    expect(screen.getByRole("dialog", { name: ROSEHIP.name })).toBe(dialog);
  });
});
