import { expect, test } from "@playwright/test";
import { resetMockServer } from "./helpers";

test.describe("Torrents Search, Details, Saved Searches, and Bulk Actions", () => {
  test.beforeEach(async ({ request }) => {
    await resetMockServer(request);
  });

  test("lists torrents, filters by query and content type, and preserves URL state on reload", async ({
    page,
  }) => {
    await page.goto("/webui/torrents");

    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();
    await expect(page.getByText("1 to 5 of 5")).toBeVisible();

    const searchInput = page.getByPlaceholder("Search");
    await searchInput.fill("Dune");
    await searchInput.press("Enter");

    await expect(page).toHaveURL(/query=Dune/);
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();
    await expect(page.getByText("Severance S02 Complete")).not.toBeVisible();
    await expect(page.getByText("1 to 1 of 1")).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/query=Dune/);
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();

    // Clear search and filter by content type
    await searchInput.fill("");
    await searchInput.press("Enter");
    await expect(page.getByText("1 to 5 of 5")).toBeVisible();

    await page.getByRole("button", { name: /^Movies/ }).click();
    await expect(page).toHaveURL(/content_type=movie/);
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();
    await expect(
      page.getByText("ubuntu-24.04.2-desktop-amd64.iso"),
    ).not.toBeVisible();
  });

  test("expands torrent details, shows files, edits tags, sends to client, refreshes peers, and opens permalink", async ({
    page,
  }) => {
    await page.goto("/webui/torrents");

    // Expand Dune row
    await page.getByText("Dune: Part Two (2024)").click();
    await expect(page.getByText(/5,420 votes/)).toBeVisible();
    await expect(page.getByText("External links:")).toBeVisible();
    await expect(page.getByRole("link", { name: "TMDB" })).toBeVisible();

    // Send to BitTorrent client
    await page
      .getByRole("button", { name: /Send to client: qBittorrent/i })
      .click();
    await expect(
      page.getByText(/Sent to client.*qBittorrent/i).first(),
    ).toBeVisible();

    // Open Files tab
    await page.getByRole("tab", { name: /Files/i }).click();
    await expect(page.getByText("Subtitles/English.srt").first()).toBeVisible();

    // Edit Tags tab: add a new tag (commits on Enter)
    await page.getByRole("tab", { name: /Edit tags/i }).click();
    const tagInput = page.getByPlaceholder(/Add a tag|tag/i).first();
    await tagInput.fill("favorite");
    await tagInput.press("Enter");
    await expect(page.getByText("favorite").first()).toBeVisible();

    // Navigate to Permalink page
    await page
      .getByRole("link", {
        name: /Dune\.Part\.Two\.2024\.2160p\.UHD\.BluRay/,
      })
      .click();
    await expect(page).toHaveURL(/\/webui\/torrents\/permalink\//);
    await expect(page.getByText("Dune: Part Two").first()).toBeVisible();
  });

  test("shows detected languages on unclassified torrents without content metadata", async ({
    page,
  }) => {
    await page.goto("/webui/torrents");
    await page.getByText("ubuntu-24.04.2-desktop-amd64.iso").click();
    await expect(page.getByText("Languages:")).toBeVisible();
    await expect(
      page.getByRole("definition").filter({ hasText: "English" }),
    ).toBeVisible();
  });

  test("refreshes peers on a torrent row", async ({ page }) => {
    await page.goto("/webui/torrents");

    const duneRow = page.locator("tr", { hasText: "Dune: Part Two (2024)" });
    await expect(duneRow.getByText("412")).toBeVisible();
    await duneRow.getByRole("button", { name: /Refresh peers/i }).click();
    await expect(duneRow.getByText("422")).toBeVisible();
  });

  test("applies, creates, and deletes saved searches", async ({ page }) => {
    await page.goto("/webui/torrents");

    // Apply pre-existing saved search
    await page.getByRole("button", { name: "4K BluRay Movies" }).click();
    await expect(page).toHaveURL(/content_type=movie/);
    await expect(page.getByText("Dune: Part Two (2024)")).toBeVisible();

    // Create a new saved search
    await page
      .getByRole("button", { name: /Save current search/i })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/Name/i).fill("E2E Movies");
    await dialog.getByRole("button", { name: /^Save$/i }).click();
    await expect(dialog).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "E2E Movies" }),
    ).toBeVisible();

    // Delete the created saved search
    const savedRow = page
      .getByRole("complementary")
      .locator("div", { has: page.getByRole("button", { name: "E2E Movies" }) })
      .last();
    await savedRow.getByRole("button", { name: /Actions/i }).click();
    await page.getByRole("menuitem", { name: /Delete/i }).click();
    await expect(
      page.getByRole("button", { name: "E2E Movies" }),
    ).not.toBeVisible();
  });

  test("performs bulk tag and bulk delete on selected torrents", async ({
    page,
  }) => {
    await page.goto("/webui/torrents");

    const archiveRow = page.locator("tr", {
      hasText: "archive-2025-dataset-bundle.tar.zst",
    });
    await archiveRow.getByRole("checkbox").click();

    // Bulk add tag
    await page.getByRole("tab", { name: /Edit tags/i }).click();
    const bulkTagInput = page.getByPlaceholder(/Add a tag|tag/i).first();
    await bulkTagInput.fill("archived");
    await bulkTagInput.press("Enter");
    await page.getByRole("button", { name: /Put tags/i }).click();
    await expect(archiveRow.getByText("archived")).toBeVisible();

    // Bulk delete
    await page.getByRole("tab", { name: /Delete/i }).click();
    await page.getByRole("button", { name: /^Delete$/i }).click();
    await expect(
      page.getByText("archive-2025-dataset-bundle.tar.zst"),
    ).not.toBeVisible();
    await expect(page.getByText("1 to 4 of 4")).toBeVisible();
  });
});
