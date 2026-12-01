import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn((url: string, key: string, options: unknown) => ({
  url,
  key,
  options,
}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const useSession = vi.fn();
vi.mock("@clerk/nextjs", () => ({ useSession }));

const { createBrowserSupabaseClient, useSupabaseClient } =
  await import("./client");

type AccessTokenOptions = { accessToken: () => Promise<string | null> };

function lastOptions(): AccessTokenOptions {
  const call = createClient.mock.calls.at(-1);
  if (!call) throw new Error("createClient was not called");
  return call[2] as AccessTokenOptions;
}

describe("createBrowserSupabaseClient", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    createClient.mockClear();
  });

  it("uses the public URL and anon key, never the service role key", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");
    createBrowserSupabaseClient(async () => null);

    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-key",
      expect.any(Object)
    );
  });

  it("forwards the Clerk session token as the Supabase access token", async () => {
    const getToken = vi.fn(async () => "clerk-session-jwt");
    createBrowserSupabaseClient(getToken);

    await expect(lastOptions().accessToken()).resolves.toBe(
      "clerk-session-jwt"
    );
    expect(getToken).toHaveBeenCalledOnce();
  });

  it("sends no token when signed out so RLS treats the request as anon", async () => {
    createBrowserSupabaseClient(async () => null);

    await expect(lastOptions().accessToken()).resolves.toBeNull();
  });

  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"])(
    "throws a clear error when %s is missing",
    (name) => {
      vi.stubEnv(name, "");

      expect(() => createBrowserSupabaseClient(async () => null)).toThrow(
        `Missing environment variable: ${name}`
      );
    }
  );
});

describe("useSupabaseClient", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    createClient.mockClear();
    useSession.mockReset();
  });

  it("forwards the signed-in Clerk session token", async () => {
    const getToken = vi.fn(async () => "clerk-session-jwt");
    useSession.mockReturnValue({ session: { getToken } });

    renderHook(() => useSupabaseClient());

    await expect(lastOptions().accessToken()).resolves.toBe(
      "clerk-session-jwt"
    );
  });

  it("returns a null token when there is no session", async () => {
    useSession.mockReturnValue({ session: null });

    renderHook(() => useSupabaseClient());

    await expect(lastOptions().accessToken()).resolves.toBeNull();
  });

  it("reuses the same client across re-renders of one session", () => {
    const session = { getToken: vi.fn(async () => "t") };
    useSession.mockReturnValue({ session });

    const { result, rerender } = renderHook(() => useSupabaseClient());
    const first = result.current;
    rerender();

    expect(result.current).toBe(first);
    expect(createClient).toHaveBeenCalledOnce();
  });

  it("keeps the client when Clerk returns a new object for the same session id", async () => {
    const staleGetToken = vi.fn(async () => "old-token");
    useSession.mockReturnValue({
      session: { id: "sess_1", getToken: staleGetToken },
    });
    const { result, rerender } = renderHook(() => useSupabaseClient());
    const first = result.current;

    const freshGetToken = vi.fn(async () => "new-token");
    useSession.mockReturnValue({
      session: { id: "sess_1", getToken: freshGetToken },
    });
    rerender();

    expect(result.current).toBe(first);
    expect(createClient).toHaveBeenCalledOnce();
    await expect(lastOptions().accessToken()).resolves.toBe("new-token");
    expect(staleGetToken).not.toHaveBeenCalled();
  });

  it("builds a new client when the session id changes", async () => {
    useSession.mockReturnValue({
      session: { id: "sess_1", getToken: vi.fn(async () => "a") },
    });
    const { result, rerender } = renderHook(() => useSupabaseClient());
    const first = result.current;

    useSession.mockReturnValue({ session: null });
    rerender();

    expect(result.current).not.toBe(first);
    expect(createClient).toHaveBeenCalledTimes(2);
    await expect(lastOptions().accessToken()).resolves.toBeNull();
  });
});
