import { expect, test } from "@playwright/test";
import { resetMockServer } from "./helpers";

test.describe("Shell, Theme, i18n, Health, and Reverse-Proxy Base Path", () => {
  test.beforeEach(async ({ request }) => {
    await resetMockServer(request);
  });

  test("redirects root to torrents, shows version badge and healthy status dialog", async ({
    page,
  }) => {
    await page.goto("/webui/");
    await expect(page).toHaveURL(/\/webui\/torrents/);
    await expect(page.getByText("bitmagnet-ng")).toBeVisible();
    await expect(page.getByText("v0.13.3-e2e")).toBeVisible();

    const healthBtn = page.getByRole("button", { name: /bitmagnet-ng is Up/i });
    await expect(healthBtn).toBeVisible();
    await healthBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("cell", { name: "Postgres" })).toBeVisible();
    await expect(
      dialog.getByRole("cell", { name: "DHT", exact: true }),
    ).toBeVisible();
  });

  test("surfaces degraded health status and error details", async ({
    page,
    request,
  }) => {
    await resetMockServer(request, { healthStatus: "down" });
    await page.goto("/webui/torrents");

    const healthBtn = page.getByRole("button", {
      name: /bitmagnet-ng is Degraded/i,
    });
    await expect(healthBtn).toBeVisible();
    await healthBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("bootstrap node unreachable")).toBeVisible();
  });

  test("migrates legacy theme preference and switches light/dark themes", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("bitmagnet-theme", "neon");
    });

    await page.goto("/webui/torrents");
    await expect(page.locator("html")).toHaveClass(/dark/);
    const migrated = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet-theme"),
    );
    expect(migrated).toBe("dark");

    await page.getByRole("button", { name: /Theme/i }).click();
    await page.getByRole("menuitem", { name: "Light" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    const stored = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet-theme"),
    );
    expect(stored).toBe("light");
  });

  test("switches UI language and persists selection", async ({ page }) => {
    await page.goto("/webui/torrents");

    await page.getByRole("button", { name: "Translate" }).click();
    await page.getByRole("menuitem", { name: "Français" }).click();

    await expect(
      page.getByRole("link", { name: "Tableau de bord" }),
    ).toBeVisible();
    const stored = await page.evaluate(() =>
      window.localStorage.getItem("bitmagnet-language"),
    );
    expect(stored).toBe("fr");

    await page.getByRole("button", { name: "Traduire" }).click();
    await page.getByRole("menuitem", { name: "English" }).click();
    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
  });

  test("works cleanly under a reverse-proxy base_path and survives reload", async ({
    page,
  }) => {
    await page.goto("/subpath/webui/torrents");
    await expect(page).toHaveURL(/\/subpath\/webui\/torrents/);
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();

    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(/\/subpath\/webui\/dashboard/);

    await page.reload();
    await expect(page).toHaveURL(/\/subpath\/webui\/dashboard/);
    await expect(
      page.getByRole("link", { name: "bitmagnet-ng" }),
    ).toBeVisible();
  });

  test("renders 404 page for unknown routes", async ({ page }) => {
    await page.goto("/webui/does-not-exist");
    await expect(page.getByText(/404|not found/i).first()).toBeVisible();
  });
});
