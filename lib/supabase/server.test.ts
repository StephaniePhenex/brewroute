import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const createClient = vi.fn((url: string, key: string, options: unknown) => ({
  url,
  key,
  options,
}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

const getToken = vi.fn<() => Promise<string | null>>();
const auth = vi.fn(async () => ({ getToken }));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

const { createServerSupabaseClient, createAdminSupabaseClient } = await import(
  "./server"
);

type ClientOptions = {
  accessToken?: () => Promise<string | null>;
  auth?: { persistSession?: boolean; autoRefreshToken?: boolean };
};

function lastCall(): [string, string, ClientOptions] {
  const call = createClient.mock.calls.at(-1);
  if (!call) throw new Error("createClient was not called");
  return call as [string, string, ClientOptions];
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  createClient.mockClear();
  auth.mockClear();
  getToken.mockReset();
});

describe("createServerSupabaseClient", () => {
  it("uses the anon key so RLS still applies", () => {
    createServerSupabaseClient();

    const [url, key] = lastCall();
    expect(url).toBe("https://example.supabase.co");
    expect(key).toBe("anon-key");
  });

  it("forwards the token from Clerk auth().getToken()", async () => {
    getToken.mockResolvedValue("clerk-session-jwt");
    createServerSupabaseClient();

    const [, , options] = lastCall();
    await expect(options.accessToken?.()).resolves.toBe("clerk-session-jwt");
    expect(auth).toHaveBeenCalledOnce();
  });

  it("reads the session per request, not when the client is built", async () => {
    createServerSupabaseClient();
    expect(auth).not.toHaveBeenCalled();

    getToken.mockResolvedValue(null);
    const [, , options] = lastCall();
    await expect(options.accessToken?.()).resolves.toBeNull();
    expect(auth).toHaveBeenCalledOnce();
  });

  it("throws a clear error when the anon key is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(() => createServerSupabaseClient()).toThrow(
      "Missing environment variable: NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
  });
});

describe("createAdminSupabaseClient", () => {
  it("uses the service role key without forwarding a user token", () => {
    createAdminSupabaseClient();

    const [url, key, options] = lastCall();
    expect(url).toBe("https://example.supabase.co");
    expect(key).toBe("service-role-key");
    expect(options.accessToken).toBeUndefined();
    expect(auth).not.toHaveBeenCalled();
  });

  it("never persists or refreshes a session", () => {
    createAdminSupabaseClient();

    const [, , options] = lastCall();
    expect(options.auth).toEqual({
      persistSession: false,
      autoRefreshToken: false,
    });
  });

  it("throws a clear error when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    expect(() => createAdminSupabaseClient()).toThrow(
      "Missing environment variable: SUPABASE_SERVICE_ROLE_KEY"
    );
  });
});
