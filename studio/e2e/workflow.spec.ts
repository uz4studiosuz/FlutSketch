import { expect, test, type Page } from "@playwright/test";

// The editor's everyday flows on a ready-made app: pages panel, go-to, script editor,
// keyboard shortcuts and the API tester.

test.use({ viewport: { width: 1440, height: 900 } });

const statusBar = (page: Page) => page.locator("footer").filter({ hasText: "widgets" });

async function openRecipes(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("fs.theme", "light");
    localStorage.setItem("fs.whatsnew", "2.3");
  });
  await page.goto("/projects");
  await page.getByRole("button", { name: /Retseptlar/ }).first().click();
  await page.waitForURL(/\/editor\/[^/]+$/);
  await page.getByRole("button", { name: "Pages", exact: true }).click();
  await expect(page.locator("aside").getByText("PAGES", { exact: false }).first()).toBeVisible();
}

/** Selects a widget anywhere in the app (Ctrl+P). */
async function jumpTo(page: Page, name: string) {
  await page.keyboard.press("Control+p");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await expect(statusBar(page)).toContainText(name);
}

test("pages panel lists every screen and opens one", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openRecipes(page);
  for (const title of ["Retseptlar", "Retsept", "Sevimlilar", "Xaridlar"]) await expect(page.locator(`aside >> text="${title}"`).first()).toBeVisible();
  await page.locator('aside >> text="Sevimlilar"').first().click();
  await expect(statusBar(page)).toContainText("favorites");
  expect(errors).toEqual([]);
});

test("Ctrl+P jumps to a widget on another screen", async ({ page }) => {
  await openRecipes(page);
  await page.keyboard.press("Control+p");
  await page.keyboard.type("shopBtn");
  await page.keyboard.press("Enter");
  await expect(statusBar(page)).toContainText("shopBtn");
});

test("event script editor highlights and reports errors on the line", async ({ page }) => {
  await openRecipes(page);
  await jumpTo(page, "shopBtn");
  await page.getByRole("button", { name: /^Events/ }).click();
  await page.getByText("Edit as code (FlutScript)").click();
  await page.getByText("On Tap").last().click();
  const editor = page.locator(".cm-editor").first();
  await expect(editor).toBeVisible();
  await expect(editor.locator(".cm-content")).toContainText("text_split");
  await editor.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nif (");
  await expect(page.locator(".cm-lintRange-error, .cm-lint-marker-error").first()).toBeVisible();
});

test("keyboard shortcuts can be changed and reset", async ({ page }) => {
  await openRecipes(page);
  await page.keyboard.press("Control+/");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("Build APK").click();
  await page.keyboard.press("Alt+B");
  await expect(dialog.getByText("Alt B")).toBeVisible();
  await dialog.getByRole("button", { name: /Reset all/ }).click();
  await expect(dialog.getByText("Alt B")).toHaveCount(0);
});

test("API source sends a request with a method and shows the answer", async ({ page }) => {
  await page.route("https://api.test.local/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [{ name: "Olma", price: 9 }, { name: "Nok", price: 12 }] }) }),
  );
  await openRecipes(page);
  await page.getByRole("button", { name: "Data & assets" }).click();
  await page.getByText("New API source").click();
  await page.getByRole("combobox", { name: "Method" }).selectOption("POST");
  await page.getByPlaceholder("https://api.example.com/products").fill("https://api.test.local/list");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("200", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /List & refresh/ }).click();
  await page.getByRole("button", { name: "items", exact: true }).click();
  await page.getByRole("button", { name: /Rows/ }).click();
  await expect(page.getByRole("cell", { name: "Olma" })).toBeVisible();
  await page.getByRole("button", { name: "Make a collection" }).click();
  await expect(page.getByText(/Collection .* created/)).toBeVisible();
});

test("problems button reports a clean template and opens the list", async ({ page }) => {
  await openRecipes(page);
  const bar = statusBar(page);
  await expect(bar.getByRole("button", { name: /No problems/ })).toBeVisible();
  await bar.getByRole("button", { name: /No problems/ }).click();
  await expect(page.getByText("Nothing to fix")).toBeVisible();
});

test("actions panel: pick an action from categories and open the flow editor", async ({ page }) => {
  await openRecipes(page);
  await jumpTo(page, "shopBtn");
  await page.getByRole("button", { name: /^Events/ }).click();
  await expect(page.getByText("Open Action Flow Editor")).toBeVisible();
  await page.getByText("Add another action").click();
  await page.getByRole("button", { name: /^Share/ }).click();
  await page.getByRole("button", { name: "Share text or link" }).click();
  await expect(page.getByRole("button", { name: "Share text or link" })).toBeVisible();
  await page.getByText("Open Action Flow Editor").click();
  const flow = page.getByRole("dialog", { name: "Action Flow Editor" });
  await expect(flow.getByText("Share text or link").first()).toBeVisible();
  await flow.getByRole("button", { name: "Close" }).click();
});

test("data schema: a JSON sample becomes data types", async ({ page }) => {
  await openRecipes(page);
  await page.getByRole("button", { name: "Data Schema" }).click();
  await page.getByRole("button", { name: "Create data type from JSON" }).click();
  await page.getByRole("button", { name: /Create 2 data types/ }).click();
  await expect(page.locator('input[value="Product"]')).toBeVisible();
  await expect(page.getByRole("button", { name: /Seller/ })).toBeVisible();
});

test("preview turns to landscape and the widget tree has its own page", async ({ page }) => {
  await openRecipes(page);
  await jumpTo(page, "shopBtn");
  await page.getByRole("button", { name: "Widget Tree", exact: true }).click();
  await page.getByPlaceholder("Search for widget…").fill("shop");
  await expect(page.locator('aside >> text="shopBtn"').first()).toBeVisible();
  const frame = page.locator('iframe[title="Flutter preview"]');
  const before = await frame.boundingBox();
  await page.getByTitle("Rotate to landscape").click();
  await expect.poll(async () => { const b = await frame.boundingBox(); return b ? b.width > b.height : false; }).toBe(true);
  expect(before!.height).toBeGreaterThan(before!.width);
});

test("simple mode: actions tab picks a trigger and steps, palette says where elements go", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("fs.theme", "light");
    localStorage.setItem("fs.whatsnew", "2.3");
  });
  await page.goto("/projects");
  await page.getByRole("button", { name: /New project|Yangi loyiha/i }).first().click();
  await page.getByRole("button", { name: /^Create$|^Yaratish$/i }).click();
  await page.waitForURL(/\/editor\/[^/]+$/);
  await expect(page.getByTestId("insert-hint")).toContainText(/end of the page|sahifa oxiriga/i);
  await page.getByRole("button", { name: /^Button|^Tugma/ }).first().click();
  await expect(page.getByTestId("insert-hint")).toContainText(/after|ostiga/i);

  await page.getByRole("tab", { name: /Actions|Amallar/ }).click();
  await page.getByTestId("quick-add-action").click();
  await page.getByTestId("action-chooser").getByPlaceholder(/What should happen|Nima bo'lsin/).fill("sms");
  await page.getByTestId("action-chooser").getByRole("button", { name: /Send SMS|SMS yuborish/ }).click();
  await page.getByTestId("quick-add-action").click();
  await page.getByTestId("action-chooser").getByRole("button", { name: /Show message|Xabar ko'rsatish/ }).click();
  await expect(page.getByText(/2 steps run in order|2 ta qadam/)).toBeVisible();
  await expect(page.getByRole("tab", { name: /Actions|Amallar/ })).toContainText("1");

  // A plain line has no actions until it is made tappable.
  await page.getByRole("button", { name: /^Line|^Chiziq/ }).first().click();
  await page.getByRole("tab", { name: /Actions|Amallar/ }).click();
  await page.getByRole("button", { name: /Make it tappable|Bosiladigan qilish/ }).click();
  await expect(page.getByRole("button", { name: /Long press|Uzoq bosilganda/ })).toBeVisible();
});
