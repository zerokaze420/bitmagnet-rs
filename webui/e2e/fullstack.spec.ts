import { expect, test } from "@playwright/test";

const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "Password123!";
const IMPORTED_NAME = "Ubuntu 24.04 Fullstack Smoke ISO";
const IMPORTED_HASH = "fedcba9876543210fedcba9876543210fedcba98";

test.describe("Full-Stack Binary + PostgreSQL Smoke Test", () => {
  test.setTimeout(90_000);

  test("authenticates, imports and searches a real torrent, inspects dashboard, and revokes session on sign out", async ({
    page,
    request,
  }) => {
    // Log in via GraphQL API to seed a real torrent into the live Postgres DB.
    const loginResp = await request.post("/graphql", {
      data: {
        query: `mutation Login($u: String!, $p: String!) {
          auth { login(username: $u, password: $p) { token } }
        }`,
        variables: { u: ADMIN_USERNAME, p: ADMIN_PASSWORD },
      },
    });
    expect(loginResp.ok()).toBeTruthy();
    const loginPayload = (await loginResp.json()) as {
      data?: { auth?: { login?: { token?: string } } };
    };
    const apiToken = loginPayload.data?.auth?.login?.token;
    expect(apiToken).toBeTruthy();

    const importLine = JSON.stringify({
      source: "e2e-smoke",
      infoHash: IMPORTED_HASH,
      name: IMPORTED_NAME,
      size: 2097152,
      contentType: "software",
      tags: ["e2e-smoke"],
    });
    const importResp = await request.post("/import", {
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/x-ndjson",
      },
      data: `${importLine}\n`,
    });
    expect(importResp.ok()).toBeTruthy();
    expect(await importResp.text()).toContain("1 items imported");

    // Wait for the background queue_server worker to classify the imported torrent.
    await expect
      .poll(
        async () => {
          const searchResp = await request.post("/graphql", {
            headers: {
              Authorization: `Bearer ${apiToken}`,
            },
            data: {
              query: `query Search($input: TorrentContentSearchQueryInput!) {
                torrentContent { search(input: $input) { items { torrent { name } } } }
              }`,
              variables: { input: { queryString: "Fullstack", limit: 10 } },
            },
          });
          if (!searchResp.ok()) {
            return false;
          }
          const body = await searchResp.text();
          return body.includes(IMPORTED_NAME);
        },
        { timeout: 45_000, intervals: [250] },
      )
      .toBe(true);

    // Verify browser sign-in flow against the compiled Go server.
    await page.goto("/webui/torrents");
    await expect(page.getByLabel("Username")).toBeVisible();

    await page.getByLabel("Username").fill(ADMIN_USERNAME);
    await page.getByLabel("Password").fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: /Sign in/i }).click();

    await expect(page.getByText(IMPORTED_NAME).first()).toBeVisible({
      timeout: 15_000,
    });

    const browserToken = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet.auth.token"),
    );
    expect(browserToken).toBeTruthy();

    // Navigate to Dashboard and verify live Postgres health check.
    await page.goto("/webui/dashboard");
    await expect(page.getByText("Postgres")).toBeVisible();

    // Navigate to Account page via user menu and sign out.
    await page.getByRole("button", { name: ADMIN_USERNAME }).click();
    await page.getByRole("menuitem", { name: /Account/i }).click();
    await expect(page).toHaveURL(/\/webui\/account/);

    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(page.getByLabel("Username")).toBeVisible();

    const clearedToken = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet.auth.token"),
    );
    expect(clearedToken).toBeNull();

    // Verify server-side logout revoked the browser JWT.
    const postLogoutResp = await request.post("/graphql", {
      headers: {
        Authorization: `Bearer ${browserToken}`,
      },
      data: {
        query: `query { auth { apiKeys { id } } }`,
      },
    });
    expect(postLogoutResp.ok()).toBeTruthy();
    expect(await postLogoutResp.text()).toContain("authentication required");
  });
});
