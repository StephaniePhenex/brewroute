import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type {
  CreateSeasonResult,
  NewSeasonInput,
} from "@/components/admin/contracts";
import { DRAFT_SEASON } from "@/components/admin/fixtures";
import { NewSeasonModal } from "@/components/admin/NewSeasonModal";

const CREATED: CreateSeasonResult = { status: 201, season: DRAFT_SEASON };

function renderModal(
  result: CreateSeasonResult | (() => Promise<CreateSeasonResult>) = CREATED
) {
  const user = userEvent.setup();
  const onCreate = vi.fn<
    (input: NewSeasonInput) => Promise<CreateSeasonResult>
  >(typeof result === "function" ? result : async () => result);
  const onCreated = vi.fn();
  render(<NewSeasonModal onCreate={onCreate} onCreated={onCreated} />);
  return { user, onCreate, onCreated };
}

const open = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: "+ New seasonal theme" }));

const field = (label: RegExp) => screen.getByLabelText(label);

async function fill(user: UserEvent) {
  await user.type(field(/season name/i), "Winter Cocoa Walk");
  await user.type(field(/^theme/i), "Warm mugs");
  await user.clear(field(/min check-ins/i));
  await user.type(field(/min check-ins/i), "4");
  await user.clear(field(/winners/i));
  await user.type(field(/winners/i), "3");
}

const submit = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: /create season/i }));

describe("NewSeasonModal (AC 1.2)", () => {
  it("is closed until + New seasonal theme is clicked", async () => {
    const { user } = renderModal();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await open(user);

    const dialog = screen.getByRole("dialog", { name: /new seasonal theme/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(field(/season name/i)).toBeInTheDocument();
    expect(field(/^theme/i)).toBeInTheDocument();
    expect(field(/min check-ins/i)).toBeInTheDocument();
    expect(field(/winners/i)).toBeInTheDocument();
  });

  it.each([
    [
      "Cancel",
      (user: UserEvent) =>
        user.click(screen.getByRole("button", { name: "Cancel" })),
    ],
    [
      "✕",
      (user: UserEvent) =>
        user.click(screen.getByRole("button", { name: /close/i })),
    ],
    [
      "the backdrop scrim",
      (user: UserEvent) => user.click(screen.getByTestId("modal-scrim")),
    ],
  ])("%s closes the modal and resets the form", async (_, close) => {
    const { user, onCreate } = renderModal();
    await open(user);
    await fill(user);

    await close(user);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await open(user);
    expect(field(/season name/i)).toHaveValue("");
    expect(field(/^theme/i)).toHaveValue("");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("clears inline errors from a failed submit when reopened", async () => {
    const { user } = renderModal({
      status: 400,
      fieldErrors: { name: "Use at least 3 characters." },
    });
    await open(user);
    await submit(user);
    expect(
      await screen.findByText("Use at least 3 characters.")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await open(user);
    expect(
      screen.queryByText("Use at least 3 characters.")
    ).not.toBeInTheDocument();
  });
});

describe("NewSeasonModal submit (AC 1.3–1.5)", () => {
  it("sends the typed values with numeric counts", async () => {
    const { user, onCreate } = renderModal();
    await open(user);
    await fill(user);
    await submit(user);

    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      name: "Winter Cocoa Walk",
      theme: "Warm mugs",
      minCheckins: 4,
      winnerCount: 3,
    });
  });

  it("keeps the modal open with inline field errors on a 400", async () => {
    const { user, onCreated } = renderModal({
      status: 400,
      fieldErrors: {
        name: "Use at least 3 characters.",
        minCheckins: "Use a whole number of 1 or more.",
      },
    });
    await open(user);
    await user.type(field(/season name/i), "Ab");
    await submit(user);

    expect(
      await screen.findByText("Use at least 3 characters.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Use a whole number of 1 or more.")
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(field(/season name/i)).toHaveAttribute("aria-invalid", "true");
    expect(field(/season name/i)).toHaveValue("Ab");
    expect(field(/winners/i)).not.toHaveAttribute("aria-invalid", "true");
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("shows a form error and stays open on a 403", async () => {
    const { user, onCreated } = renderModal({
      status: 403,
      formError: "Only organizers can create seasons.",
    });
    await open(user);
    await fill(user);
    await submit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only organizers can create seasons."
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("closes and hands the new DRAFT season to onCreated on a 201", async () => {
    const { user, onCreated } = renderModal();
    await open(user);
    await fill(user);
    await submit(user);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(onCreated).toHaveBeenCalledExactlyOnceWith(DRAFT_SEASON);
  });

  it("disables Create season while the request is in flight", async () => {
    let resolve: (r: CreateSeasonResult) => void = () => {};
    const { user, onCreate } = renderModal(
      () => new Promise((r) => (resolve = r))
    );
    await open(user);
    await fill(user);
    await submit(user);

    expect(
      screen.getByRole("button", { name: /create season/i })
    ).toBeDisabled();
    await submit(user);
    expect(onCreate).toHaveBeenCalledTimes(1);

    resolve(CREATED);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });
});
