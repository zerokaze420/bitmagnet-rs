import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth-context";
import { AUTH_TOKEN_STORAGE_KEY } from "../graphql/client";
import { api } from "../graphql/api";

vi.mock("../graphql/api", () => ({
  api: {
    authStatus: vi.fn(),
    authMe: vi.fn(),
    authLogin: vi.fn(),
    authSetupInitialAdmin: vi.fn(),
  },
}));

describe("AuthProvider logout", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.mocked(api.authStatus).mockResolvedValue({
      enabled: true,
      allowAnonymousRead: false,
      hasUsers: true,
      proxyEnabled: false,
    });
    vi.mocked(api.authMe).mockResolvedValue({
      authenticated: true,
      authMethod: "jwt",
      role: "admin",
      username: "admin",
      user: null,
    });
  });

  it("calls POST /auth/logout with bearer token and clears stored JWT", async () => {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "test.jwt.token");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    let authRef: ReturnType<typeof useAuth> | undefined;
    function Harness() {
      authRef = useAuth();
      return null;
    }

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Harness />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(authRef?.state.loaded).toBe(true));

    await act(async () => {
      await authRef?.logout();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/auth/logout"),
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "Bearer test.jwt.token",
        },
      }),
    );
    expect(localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
