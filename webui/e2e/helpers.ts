import type { APIRequestContext } from "@playwright/test";

export type MockResetConfig = {
  authEnabled?: boolean;
  allowAnonymousRead?: boolean;
  hasUsers?: boolean;
  healthStatus?: "up" | "down";
};

export async function resetMockServer(
  request: APIRequestContext,
  config: MockResetConfig = {},
) {
  if (process.env.PLAYWRIGHT_BASE_URL) {
    return;
  }
  const res = await request.post("/__e2e/reset", { data: config });
  if (!res.ok()) {
    throw new Error(`Failed to reset E2E mock server: ${res.status()}`);
  }
}
