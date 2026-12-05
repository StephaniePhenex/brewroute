import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_EXPLORER } from "@/lib/mocks/explore";
import type { ExplorerSession } from "@/lib/types/explore";

const REDIRECT = new Error("NEXT_REDIRECT");

const mocks = vi.hoisted(() => ({
  getRequestExplorerSession: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/requestSession", () => ({
  getRequestExplorerSession: mocks.getRequestExplorerSession,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const { default: AdminLayout, dynamic } = await import("@/app/admin/layout");

const USER: ExplorerSession = { ...MOCK_EXPLORER, role: "USER" };
const ADMIN: ExplorerSession = { ...MOCK_EXPLORER, role: "ADMIN" };

async function renderLayout() {
  render(
    await AdminLayout({ children: <p data-testid="admin-child">secret</p> })
  );
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.redirect.mockImplementation(() => {
    throw REDIRECT;
  });
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

describe("admin layout gate (ADR-1, AC 1.1)", () => {
  it("is rendered per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("renders its children for an ADMIN", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(ADMIN);
    await renderLayout();
    expect(screen.getByTestId("admin-child")).toBeInTheDocument();
    expect(screen.queryByText(/403/)).not.toBeInTheDocument();
  });

  it("shows 403 Forbidden and none of its children for a USER", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(USER);
    await renderLayout();

    expect(
      screen.getByRole("heading", { name: "403 Forbidden" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("admin-child")).not.toBeInTheDocument();
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("offers a way back to EXPLORE from the 403 view", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(USER);
    await renderLayout();
    expect(screen.getByRole("link", { name: /explore/i })).toHaveAttribute(
      "href",
      "/"
    );
  });

  it("logs the denial server-side without the user's id or name (A09)", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(USER);
    await renderLayout();

    expect(warn).toHaveBeenCalledTimes(1);
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toMatch(/403/);
    expect(logged).not.toContain(USER.userId);
    expect(logged).not.toContain(USER.displayName);
  });

  it("sends a signed-out request to sign-in (302 first, never 403)", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(null);
    await expect(renderLayout()).rejects.toBe(REDIRECT);

    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith(
      "/sign-in?redirect_url=%2Fadmin"
    );
    expect(screen.queryByTestId("admin-child")).not.toBeInTheDocument();
  });
});
