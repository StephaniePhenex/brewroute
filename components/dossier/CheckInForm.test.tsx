import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckInForm } from "@/components/dossier/CheckInForm";
import type { CheckInResult, SubmitReview } from "@/components/dossier/checkIn";
import { mockReducedMotion } from "@/components/dossier/testUtils";

const TONE = { fill: "#9EB09E", ink: "#1F2D24" };
const NOTE = "Floral Kenyan pour-over, very quiet at 9am.";

function renderForm(onSubmitReview: SubmitReview = vi.fn()) {
  const user = userEvent.setup();
  render(
    <CheckInForm
      cafeId="cafe-fern-filter"
      cafeName="Fern & Filter"
      tone={TONE}
      onSubmitReview={onSubmitReview}
    />
  );
  return { user };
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
    const onSubmitReview = vi.fn<SubmitReview>(async () => ({
      ok: true,
      firstStamp: true,
    }));
    const { user } = renderForm(onSubmitReview);
    await pickScores(user, [4, 5, 3]);
    await user.type(screen.getByLabelText("Tasting note"), `  ${NOTE}  `);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(onSubmitReview).toHaveBeenCalledTimes(1);
    expect(onSubmitReview).toHaveBeenCalledWith({
      cafeId: "cafe-fern-filter",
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

    pending.resolve({ ok: true, firstStamp: true });
    expect(await screen.findByTestId("stamp-unlock")).toBeInTheDocument();
  });

  it("shows the stamp unlock on a first check-in", async () => {
    const { user } = renderForm(async () => ({ ok: true, firstStamp: true }));
    await pickScores(user);
    await user.type(screen.getByLabelText("Tasting note"), NOTE);
    await user.click(screen.getByRole("button", { name: "Stamp this café" }));

    expect(await screen.findByTestId("stamp-unlock")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tasting note")).not.toBeInTheDocument();
  });

  it("confirms a repeat review without a new stamp (AC 5.5)", async () => {
    const { user } = renderForm(async () => ({ ok: true, firstStamp: false }));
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
      ok: false,
      message: "Check the highlighted fields.",
      fieldErrors: { note: "Tasting note must be at least 10 characters." },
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
});
