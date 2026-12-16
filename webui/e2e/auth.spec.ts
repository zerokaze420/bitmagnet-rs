import { expect, test } from "@playwright/test";
import { resetMockServer } from "./helpers";

test.describe("Authentication, Initial Setup, and Account Management", () => {
  test("gates access when auth is enabled, handles invalid login, logs in, manages API keys and users, and signs out", async ({
    page,
    request,
  }) => {
    await resetMockServer(request, {
      authEnabled: true,
      allowAnonymousRead: false,
      hasUsers: true,
    });

    await page.goto("/webui/torrents");

    // Sign in gate is rendered
    await expect(page.getByLabel("Username")).toBeVisible();

    // Invalid password shows error
    await page.getByLabel("Username").fill("admin");
    await page.getByLabel("Password").fill("wrongpass");
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page.getByRole("alert")).toContainText(
      /invalid username or password/i,
    );

    // Valid admin login
    await page.getByLabel("Password").fill("adminpassword");
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();

    const token = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet.auth.token"),
    );
    expect(token).toBeTruthy();

    // Navigate to Account page
    await page.getByRole("button", { name: "admin" }).click();
    await page.getByRole("menuitem", { name: /Account/i }).click();
    await expect(page).toHaveURL(/\/webui\/account/);
    await expect(page.getByText("Sonarr Integration")).toBeVisible();

    // Create an API key
    await page.locator("#api-key-name").fill("Radarr E2E");
    await page.getByRole("button", { name: /Create API key/i }).click();
    await expect(page.getByText(/_secret_token/)).toBeVisible();
    await expect(page.getByText("Radarr E2E")).toBeVisible();

    // Create a new user
    await page.locator("#new-username").fill("alice");
    await page.locator("#new-user-password").fill("alicepassword");
    await page.getByRole("button", { name: /Create user/i }).click();
    await expect(page.getByText("alice")).toBeVisible();

    // Sign out clears token and returns to login gate
    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(page.getByLabel("Username")).toBeVisible();
    const clearedToken = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet.auth.token"),
    );
    expect(clearedToken).toBeNull();
  });

  test("completes initial admin setup when auth is enabled with no users", async ({
    page,
    request,
  }) => {
    await resetMockServer(request, {
      authEnabled: true,
      allowAnonymousRead: false,
      hasUsers: false,
    });

    await page.goto("/webui/torrents");
    await expect(page.getByLabel(/Confirm password/i)).toBeVisible();

    await page.getByLabel("Username").fill("firstadmin");
    await page.getByLabel(/^Password$/i).fill("supersecret123");
    await page.getByLabel(/Confirm password/i).fill("supersecret123");
    await page.getByRole("button", { name: /Create admin|Set up/i }).click();

    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();
  });
});
