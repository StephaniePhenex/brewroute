import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StampViewProps } from "@/components/stamp/StampView";
import { MOCK_EXPLORER } from "@/lib/mocks/explore";
import { MOCK_STAMP_DATA } from "@/lib/mocks/stamp";

const mocks = vi.hoisted(() => ({
  client: { from: () => undefined },
  getStampData: vi.fn(),
  getRequestExplorerSession: vi.fn(),
  viewProps: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(() => mocks.client),
}));
vi.mock("@/lib/queries/reviews", () => ({
  getStampData: mocks.getStampData,
}));
vi.mock("@/lib/auth/requestSession", () => ({
  getRequestExplorerSession: mocks.getRequestExplorerSession,
}));
// StampView is covered on its own; here we only check what the page feeds it.
vi.mock("@/components/stamp/StampView", () => ({
  StampView: (props: StampViewProps) => {
    mocks.viewProps(props);
    return <div data-testid="stamp-view" />;
  },
}));

const { default: StampPage, dynamic } = await import("@/app/stamp/page");

async function renderPage() {
  render(await StampPage());
  return mocks.viewProps.mock.calls.at(-1)?.[0] as StampViewProps;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getStampData.mockResolvedValue(MOCK_STAMP_DATA);
  mocks.getRequestExplorerSession.mockResolvedValue(MOCK_EXPLORER);
});

describe("STAMP page (Issue #8)", () => {
  it("is rendered per request, since stamps depend on the session", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("reads the archive from Supabase with the user-scoped client", async () => {
    const props = await renderPage();
    expect(mocks.getStampData).toHaveBeenCalledWith(mocks.client);
    expect(props.data).toBe(MOCK_STAMP_DATA);
  });

  it("passes the request's Explorer session", async () => {
    const props = await renderPage();
    expect(props.session).toBe(MOCK_EXPLORER);
  });

  it("passes null when there is no session", async () => {
    mocks.getRequestExplorerSession.mockResolvedValue(null);
    expect((await renderPage()).session).toBeNull();
  });
});
