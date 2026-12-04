import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckInForm } from "@/components/dossier/CheckInForm";
import type {
  CheckInResult,
  CreatedReview,
  SubmitReview,
} from "@/components/dossier/checkIn";
import { mockReducedMotion } from "@/components/dossier/testUtils";

const TONE = { fill: "#9EB09E", ink: "#1F2D24" };
const NOTE = "Floral Kenyan pour-over, very quiet at 9am.";

const CAFE_ID = "00000000-0000-4000-8000-000000000003";

/** A `201` from createReview (Ray's CreateReviewResult). */
function created(firstStamp: boolean): CreatedReview {
  return {
    status: 201,
    firstStamp,
    uniqueCafes: 3,
    review: {
      id: "review-new",
      userId: "u-explorer",
      cafeId: CAFE_ID,
      seasonId: "season-autumn-2026",
      coffeeQuality: 4,
      ambiance: 5,
      workspaceFriendliness: 3,
      note: NOTE,
      createdAt: "2026-12-01T20:00:00.000Z",
      authorName: "Wren",
    },
  };
}

function renderForm(
  onSubmitReview: SubmitReview = vi.fn(),
  extra: {
    onCreated?: (result: CreatedReview) => void;
    onRedirect?: (location: string) => void;
  } = {}
) {
  const user = userEvent.setup();
  render(
    <CheckInForm
      cafeId={CAFE_ID}
      cafeName="Fern & Filter"
      tone={TONE}
      onSubmitReview={onSubmitReview}
      {...extra}
    />
  );
  return { user };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await pickScores(user);
  await user.type(screen.getByLabelText("Tasting note"), NOTE);
  await user.click(screen.getByRole("button", { name: "Stamp this café" }));
}

function group(name: string) {
  return screen.getByRole("radiogroup", { name });
}

async function pickScores(
  user: ReturnType<typeof userEvent.setup>,
  scores: [number, number, number] = [4, 5, 3]
) {
  const names = ["Coffee quality", "Ambiance", "Workspace friendliness"];
  for (const [i, name] of names.entries()) {
    await user.click(
      within(group(name)).getByRole("radio", { name: String(scores[i]) })
    );
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  mockReducedMotion(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CheckInForm — score pickers (AC 5.2)", () => {
  it("renders three labelled 1–5 radiogroups", () => {
    renderForm();
    for (const name of [
      "Coffee quality",
      "Ambiance",
      "Workspace friendliness",
    ]) {
      const radios = within(group(name)).getAllByRole("radio");
      expect(radios.map((r) => r.getAttribute("value"))).toEqual([
        "1",
        "2",
        "3",
        "4",
        "5",
      ]);
      radios.forEach((r) => expect(r).not.toBeChecked());
    }
  });

  it("selects exactly one score per criterion", async () => {
    const { user } = renderForm();
    const coffee = within(group("Coffee quality"));
    await user.click(coffee.getByRole("radio", { name: "2" }));
    await user.click(coffee.getByRole("radio", { name: "5" }));
    expect(coffee.getByRole("radio", { name: "5" })).toBeChecked();
    expect(coffee.getByRole("radio", { name: "2" })).not.toBeChecked();
    expect(
      within(group("Ambiance")).getByRole("radio", { name: "5" })
    ).not.toBeChecked();
  });

  it("blocks submit and flags each unscored criterion inline", async () => {
    const onSubmitReview = vi.fn<SubmitReview>();
    const { user } = renderForm(onSubmitReview);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(
      within(group("Coffee quality")).getByRole("radio", { name: "4" })
    );
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(onSubmitReview).not.toHaveBeenCalled();
    expect(group("Coffee quality")).not.toHaveAttribute("aria-invalid");
    for (const name of ["Ambiance", "Workspace friendliness"]) {
      expect(group(name)).toHaveAttribute("aria-invalid", "true");
      expect(group(name)).toHaveAccessibleDescription(/1 to 5/);
    }
  });
});

describe("CheckInForm — tasting note (AC 5.2)", () => {
  it("shows a live n/500 counter", async () => {
    const { user } = renderForm();
    const counter = screen.getByTestId("note-counter");
    expect(counter).toHaveTextContent("0/500");
    await user.type(screen.getByLabelText("Tasting note"), "Silky");
    expect(counter).toHaveTextContent("5/500");
    expect(screen.getByLabelText("Tasting note")).toHaveAccessibleDescription(
      /5\/500/
    );
  });

  it("explains a note under 10 characters and keeps the form open", async () => {
    const onSubmitReview = vi.fn<SubmitReview>();
    const { user } = renderForm(onSubmitReview);
    await pickScores(user);
    const note = screen.getByLabelText("Tasting note");
    await user.type(note, "   Nice!   ");
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(onSubmitReview).not.toHaveBeenCalled();
    expect(note).toHaveAttribute("aria-invalid", "true");
    expect(note).toHaveAccessibleDescription(/at least 10 characters/);
  });

  it("explains a note over 500 characters", async () => {
    const onSubmitReview = vi.fn<SubmitReview>();
    const { user } = renderForm(onSubmitReview);
    await pickScores(user);
    const note = screen.getByLabelText("Tasting note");
    await user.click(note);
    await user.paste("a".repeat(501));
    expect(screen.getByTestId("note-counter")).toHaveTextContent("501/500");
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(onSubmitReview).not.toHaveBeenCalled();
    expect(note).toHaveAccessibleDescription(/500 characters or fewer/);
  });

  it("clears the note error once the note becomes valid", async () => {
    const { user } = renderForm();
    const note = screen.getByLabelText("Tasting note");
    await user.type(note, "Short");
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));
    expect(note).toHaveAttribute("aria-invalid", "true");
    await user.type(note, " but sweet");
    expect(note).not.toHaveAttribute("aria-invalid");
  });
});

describe("CheckInForm — submission (AC 5.3 / AC 5.5)", () => {
  it("calls onSubmitReview with the typed, cleaned payload", async () => {
    const onSubmitReview = vi.fn<SubmitReview>(async () => created(true));
    const { user } = renderForm(onSubmitReview);
    await pickScores(user, [4, 5, 3]);
    await user.type(screen.getByLabelText("Tasting note"), `  ${NOTE}  `);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(onSubmitReview).toHaveBeenCalledTimes(1);
    expect(onSubmitReview).toHaveBeenCalledWith({
      cafeId: CAFE_ID,
      coffeeQuality: 4,
      ambiance: 5,
      workspaceFriendliness: 3,
      note: NOTE,
    });
  });

  it("shows a pending state and ignores double submits", async () => {
    const pending = deferred<CheckInResult>();
    const onSubmitReview = vi.fn<SubmitReview>(() => pending.promise);
    const { user } = renderForm(onSubmitReview);
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    const busy = screen.getByRole("button", { name: "Stamping…" });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("form", { name: /check in/i })).toHaveAttribute(
      "aria-busy",
      "true"
    );
    await user.click(busy);
    expect(onSubmitReview).toHaveBeenCalledTimes(1);

    pending.resolve(created(true));
    expect(await screen.findByTestId("stamp-unlock")).toBeInTheDocument();
  });

  it("shows the stamp unlock on a first check-in", async () => {
    const { user } = renderForm(async () => created(true));
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(await screen.findByTestId("stamp-unlock")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tasting note")).not.toBeInTheDocument();
  });

  it("confirms a repeat review without a new stamp (AC 5.5)", async () => {
    const { user } = renderForm(async () => created(false));
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /note saved.*already stamped/i
    );
    expect(screen.queryByTestId("stamp-unlock")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add another note" }));
    expect(screen.getByLabelText("Tasting note")).toHaveValue("");
  });

  it("shows server field errors and keeps the draft (400)", async () => {
    const { user } = renderForm(async () => ({
      status: 400,
      fieldErrors: { note: "Write at least 10 characters." },
    }));
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check the highlighted fields."
    );
    const note = screen.getByLabelText("Tasting note");
    expect(note).toHaveValue(NOTE);
    expect(note).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("button", { name: "Stamp this café" })
    ).toBeEnabled();
  });

  it("shows a generic error when the submit throws", async () => {
    const { user } = renderForm(async () => {
      throw new Error("network down");
    });
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not saved.*try again/i
    );
    expect(screen.queryByText(/network down/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Tasting note")).toHaveValue(NOTE);
  });

  it("hands the 201 result to onCreated so the explorer can re-stamp", async () => {
    const onCreated = vi.fn();
    const result = created(true);
    const { user } = renderForm(async () => result, { onCreated });
    await fillAndSubmit(user);

    await screen.findByTestId("stamp-unlock");
    expect(onCreated).toHaveBeenCalledWith(result);
  });

  it("shows a form-level 400 (café closed) without field errors", async () => {
    const { user } = renderForm(async () => ({
      status: 400,
      fieldErrors: {},
      formError: "This café isn't open for check-ins this season.",
    }));
    await fillAndSubmit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This café isn't open for check-ins this season."
    );
    expect(screen.getByLabelText("Tasting note")).not.toHaveAttribute(
      "aria-invalid"
    );
  });

  it("surfaces a cafeId field error in the alert, not on an input", async () => {
    const { user } = renderForm(async () => ({
      status: 400,
      fieldErrors: { cafeId: "Choose a café to check in at." },
    }));
    await fillAndSubmit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a café to check in at."
    );
  });

  it.each([403, 500] as const)("shows the %s formError", async (status) => {
    const { user } = renderForm(async () => ({
      status,
      formError: "You can't check in here right now.",
    }));
    await fillAndSubmit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can't check in here right now."
    );
    expect(screen.getByLabelText("Tasting note")).toHaveValue(NOTE);
  });

  it("follows a 302 to sign-in (AC 5.1)", async () => {
    const onRedirect = vi.fn();
    const location = "/sign-in?redirect_url=%2F%3Fcafe%3D" + CAFE_ID;
    const { user } = renderForm(async () => ({ status: 302, location }), {
      onRedirect,
    });
    await fillAndSubmit(user);

    expect(onRedirect).toHaveBeenCalledWith(location);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("CheckInForm — counter units", () => {
  it("counts code points like Postgres char_length, so an emoji is 1", async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText("Tasting note"), "☕️🍑");
    // ☕ + U+FE0F variation selector + 🍑 = 3 code points (4 UTF-16 units).
    expect(screen.getByTestId("note-counter")).toHaveTextContent("3/500");
  });
});
