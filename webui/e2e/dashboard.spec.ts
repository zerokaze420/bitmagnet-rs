import { expect, test } from "@playwright/test";
import { resetMockServer } from "./helpers";

test.describe("Dashboard: Home, Torrents Metrics, Queues, and Feeds", () => {
  test.beforeEach(async ({ request }) => {
    await resetMockServer(request);
  });

  test("navigates dashboard sections and renders torrent metrics chart", async ({
    page,
  }) => {
    await page.goto("/webui/dashboard");
    await expect(page.getByText("Postgres")).toBeVisible();

    await page.getByRole("link", { name: "Torrents" }).last().click();
    await expect(page).toHaveURL(/\/webui\/dashboard\/torrents/);
    await expect(page.locator(".recharts-responsive-container")).toBeVisible();
  });

  test("renders queues visualize, filters jobs, and runs queue admin dialogs", async ({
    page,
  }) => {
    await page.goto("/webui/dashboard/queues");
    await expect(page).toHaveURL(/\/webui\/dashboard\/queues\/visualize/);
    await expect(
      page.locator(".recharts-responsive-container").first(),
    ).toBeVisible();

    // Switch to Jobs tab
    await page.getByRole("link", { name: "Jobs" }).click();
    await expect(page).toHaveURL(/\/webui\/dashboard\/queues\/jobs/);
    await expect(page.getByText("1 to 3 of 3")).toBeVisible();

    // Expand failed job to see error and payload
    const failedRow = page.locator("tr", { hasText: /failed/i }).first();
    await failedRow.click();
    await expect(
      page.getByText("tmdb: request timeout after 10s"),
    ).toBeVisible();

    // Switch to Admin tab and test Purge Jobs dialog
    await page.getByRole("link", { name: "Admin" }).click();
    await expect(page).toHaveURL(/\/webui\/dashboard\/queues\/admin/);

    await page.getByRole("button", { name: /Purge jobs/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Purge/i }).click();
    await expect(dialog.getByText(/Purged|Done|Success/i)).toBeVisible();
  });

  test("manages RSS feeds, tests URL, syncs Prowlarr, and tests BitTorrent client", async ({
    page,
  }) => {
    await page.goto("/webui/dashboard/feeds");

    await expect(page.getByText("Ubuntu Releases RSS")).toBeVisible();
    await expect(page.getByText("1337x", { exact: true })).toBeVisible();
    await expect(page.getByText("qBittorrent", { exact: true })).toBeVisible();

    // Poll existing feed
    await page.getByRole("button", { name: /Poll now/i }).click();
    await expect(page.getByText(/3/).first()).toBeVisible();

    // Test Prowlarr Sync Now
    await page
      .getByRole("button", { name: /Sync now/i })
      .first()
      .click();

    // Test BitTorrent client connection
    await page.getByRole("button", { name: /Test connection/i }).click();
    await expect(page.getByText("qBittorrent v5.0.3")).toBeVisible();

    // Create a new RSS feed via inline Add RSS Feed form
    await page.locator("#feed-name").fill("Debian Releases RSS");
    await page.locator("#feed-url").fill("https://cdimage.debian.org/rss.xml");
    await page.getByRole("button", { name: /Test URL/i }).click();
    await expect(page.getByText("Sample Release 1")).toBeVisible();
    await page.getByRole("button", { name: /Create feed/i }).click();
    await expect(page.getByText("Debian Releases RSS")).toBeVisible();
  });
});
