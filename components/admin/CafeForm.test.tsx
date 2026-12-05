import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CafeForm, type CafeFormProps } from "@/components/admin/CafeForm";
import type { CafeInput, SaveCafeResult } from "@/components/admin/contracts";
import { MANAGED_CAFES } from "@/components/admin/fixtures";

const FERN = MANAGED_CAFES[0]!;
const TAGS = ["Quiet / Reading", "Pour-over", "Jazz"];

function renderForm(props: Partial<CafeFormProps> = {}) {
  const user = userEvent.setup();
  const handlers = {
    onCreate: vi.fn<(input: CafeInput) => Promise<SaveCafeResult>>(
      async (input) => ({
        status: 201,
        cafe: { ...FERN, id: "cafe-new", ...input },
      })
    ),
    onUpdate: vi.fn<
      (cafeId: string, input: CafeInput) => Promise<SaveCafeResult>
    >(async (cafeId, input) => ({
      status: 200,
      cafe: { ...FERN, id: cafeId, ...input },
    })),
    onSaved: vi.fn(),
    onToast: vi.fn(),
    onCancelEdit: vi.fn(),
  };
  const view = render(
    <CafeForm
      cafe={null}
      draftCoords={null}
      availableTags={TAGS}
      {...handlers}
      {...props}
    />
  );
  return { user, ...handlers, ...view };
}

const field = (label: RegExp) => screen.getByLabelText(label);
const save = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: /save café/i }));
const tag = (name: string) => screen.getByRole("button", { name });

async function fillValid(user: UserEvent) {
  await user.type(field(/^name/i), "Ochre Hour");
  await user.type(field(/address/i), "88 Main St, Vancouver");
  await user.type(field(/latitude/i), "49.2731");
  await user.type(field(/longitude/i), "-123.1002");
  await user.click(tag("Jazz"));
}

describe("CafeForm coordinates (AC 2.1)", () => {
  it("fills Latitude and Longitude from a map click to 4 decimals", () => {
    renderForm({ draftCoords: { latitude: 49.28, longitude: -123.1207 } });
    expect(field(/latitude/i)).toHaveValue("49.2800");
    expect(field(/longitude/i)).toHaveValue("-123.1207");
  });

  it("replaces the coordinates when the map is clicked again", () => {
    const { rerender, onCreate, onUpdate, onSaved, onToast, onCancelEdit } =
      renderForm({ draftCoords: { latitude: 49.28, longitude: -123.12 } });
    rerender(
      <CafeForm
        cafe={null}
        draftCoords={{ latitude: 49.3, longitude: -123.05 }}
        availableTags={TAGS}
        {...{ onCreate, onUpdate, onSaved, onToast, onCancelEdit }}
      />
    );
    expect(field(/latitude/i)).toHaveValue("49.3000");
    expect(field(/longitude/i)).toHaveValue("-123.0500");
  });
});

describe("CafeForm create (AC 2.2, 2.3)", () => {
  it("starts in create mode with empty fields and no tag selected", () => {
    renderForm();
    expect(screen.getByRole("heading", { name: /add a café/i })).toBeVisible();
    expect(field(/^name/i)).toHaveValue("");
    for (const name of TAGS) {
      expect(tag(name)).toHaveAttribute("aria-pressed", "false");
    }
  });

  it("calls onCreate with numeric coordinates and the selected tags", async () => {
    const { user, onCreate, onUpdate } = renderForm();
    await fillValid(user);
    await save(user);

    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      name: "Ochre Hour",
      address: "88 Main St, Vancouver",
      latitude: 49.2731,
      longitude: -123.1002,
      tags: ["Jazz"],
    });
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("reports a 201 with a toast and onSaved", async () => {
    const { user, onSaved, onToast } = renderForm();
    await fillValid(user);
    await save(user);

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(onSaved.mock.calls[0]![0]).toMatchObject({ name: "Ochre Hour" });
    expect(onToast).toHaveBeenCalledWith(
      expect.objectContaining({ status: 201 })
    );
  });

  it("shows inline field errors and fires a 400 toast", async () => {
    const { user, onSaved, onToast } = renderForm({
      onCreate: vi.fn(async () => ({
        status: 400 as const,
        fieldErrors: {
          name: "Name is required.",
          latitude: "Latitude must be between -90 and 90.",
          tags: "Pick at least one tag.",
        },
      })),
    });
    await save(user);

    expect(await screen.findByText("Name is required.")).toBeInTheDocument();
    expect(
      screen.getByText("Latitude must be between -90 and 90.")
    ).toBeInTheDocument();
    expect(screen.getByText("Pick at least one tag.")).toBeInTheDocument();
    expect(field(/^name/i)).toHaveAttribute("aria-invalid", "true");
    expect(field(/latitude/i)).toHaveAttribute("aria-invalid", "true");
    expect(field(/address/i)).not.toHaveAttribute("aria-invalid", "true");
    expect(onToast).toHaveBeenCalledWith(
      expect.objectContaining({ status: 400 })
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("toasts a 403 form error without saving", async () => {
    const { user, onSaved, onToast } = renderForm({
      onCreate: vi.fn(async () => ({
        status: 403 as const,
        formError: "Only organizers can edit cafés.",
      })),
    });
    await fillValid(user);
    await save(user);

    await waitFor(() =>
      expect(onToast).toHaveBeenCalledWith({
        status: 403,
        message: "Only organizers can edit cafés.",
      })
    );
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("CafeForm custom tags (AC 2.4)", () => {
  it("adds and selects a custom tag with the + button", async () => {
    const { user } = renderForm();
    await user.type(field(/new tag/i), "Vinyl");
    await user.click(screen.getByRole("button", { name: /add tag/i }));

    expect(tag("Vinyl")).toHaveAttribute("aria-pressed", "true");
    expect(field(/new tag/i)).toHaveValue("");
  });

  it("adds and selects a custom tag with Enter, without submitting", async () => {
    const { user, onCreate } = renderForm();
    await user.type(field(/new tag/i), "Vinyl{Enter}");

    expect(tag("Vinyl")).toHaveAttribute("aria-pressed", "true");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("never duplicates a tag; re-adding one just selects it", async () => {
    const { user } = renderForm();
    await user.type(field(/new tag/i), "Vinyl{Enter}");
    await user.type(field(/new tag/i), "  Vinyl {Enter}");
    await user.type(field(/new tag/i), "Jazz{Enter}");

    expect(screen.getAllByRole("button", { name: "Vinyl" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Jazz" })).toHaveLength(1);
    expect(tag("Jazz")).toHaveAttribute("aria-pressed", "true");
  });

  it("ignores a blank tag", async () => {
    const { user } = renderForm();
    const before = screen.getAllByRole("button").length;
    await user.type(field(/new tag/i), "   {Enter}");
    expect(screen.getAllByRole("button")).toHaveLength(before);
  });

  it("toggles an existing tag off again", async () => {
    const { user } = renderForm();
    await user.click(tag("Pour-over"));
    expect(tag("Pour-over")).toHaveAttribute("aria-pressed", "true");
    await user.click(tag("Pour-over"));
    expect(tag("Pour-over")).toHaveAttribute("aria-pressed", "false");
  });

  it("sends custom tags with the café", async () => {
    const { user, onCreate } = renderForm();
    await fillValid(user);
    await user.type(field(/new tag/i), "Vinyl{Enter}");
    await save(user);

    expect(onCreate.mock.calls[0]![0].tags).toEqual(["Jazz", "Vinyl"]);
  });
});

describe("CafeForm edit mode (AC 2.1, 2.3)", () => {
  it("loads the selected café into the form", () => {
    renderForm({ cafe: FERN });
    expect(screen.getByRole("heading", { name: /edit café/i })).toBeVisible();
    expect(field(/^name/i)).toHaveValue(FERN.name);
    expect(field(/address/i)).toHaveValue(FERN.address);
    expect(field(/latitude/i)).toHaveValue(FERN.latitude.toFixed(4));
    expect(field(/longitude/i)).toHaveValue(FERN.longitude.toFixed(4));
    for (const name of FERN.tags) {
      expect(tag(name)).toHaveAttribute("aria-pressed", "true");
    }
  });

  it("Save calls onUpdate with the café id, never onCreate", async () => {
    const { user, onCreate, onUpdate, onToast } = renderForm({ cafe: FERN });
    await user.clear(field(/^name/i));
    await user.type(field(/^name/i), "Fern & Filter Annex");
    await save(user);

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(FERN.id, {
      name: "Fern & Filter Annex",
      address: FERN.address,
      latitude: Number(FERN.latitude.toFixed(4)),
      longitude: Number(FERN.longitude.toFixed(4)),
      tags: FERN.tags,
    });
    expect(onCreate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(onToast).toHaveBeenCalledWith(
        expect.objectContaining({ status: 200 })
      )
    );
  });

  it("returns to create mode when the selection is cleared", () => {
    const { rerender, onCreate, onUpdate, onSaved, onToast, onCancelEdit } =
      renderForm({ cafe: FERN });
    rerender(
      <CafeForm
        cafe={null}
        draftCoords={null}
        availableTags={TAGS}
        {...{ onCreate, onUpdate, onSaved, onToast, onCancelEdit }}
      />
    );
    expect(screen.getByRole("heading", { name: /add a café/i })).toBeVisible();
    expect(field(/^name/i)).toHaveValue("");
  });

  it("Cancel edit hands control back to the parent", async () => {
    const { user, onCancelEdit } = renderForm({ cafe: FERN });
    await user.click(screen.getByRole("button", { name: /cancel edit/i }));
    expect(onCancelEdit).toHaveBeenCalledTimes(1);
  });
});
