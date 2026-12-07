import { expect, test } from "@playwright/test";

test("landing page loads without uncaught page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page).toHaveTitle(/FlutterSketch/i);
  expect(errors).toEqual([]);
});

test("opening a sample saves to IndexedDB and survives full page reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/projects");
  await expect(page.getByText("FlutterSketch").first()).toBeVisible();

  // Click "Open a sample" button on the dashboard hero.
  await page.getByRole("button", { name: /Open a sample|Namuna ochish/i }).click();
  await page.waitForURL(/\/editor\/[^/]+$/);

  const projectId = page.url().split("/").pop()!;

  // Verify the project is stored in IndexedDB (`flutsketch_db` -> `projects`).
  const inIdb = await page.evaluate(async (id) => {
    return new Promise<boolean>((resolve) => {
      const req = indexedDB.open("flutsketch_db", 1);
      req.onerror = () => resolve(false);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("projects")) return resolve(false);
        const tx = db.transaction("projects", "readonly");
        const getReq = tx.objectStore("projects").get(id);
        getReq.onsuccess = () => resolve(Boolean(getReq.result));
        getReq.onerror = () => resolve(false);
      };
    });
  }, projectId);
  expect(inIdb).toBe(true);

  // Full reload must restore the project from IndexedDB without showing "Project not found."
  await page.reload();
  await expect(page.getByText(/Project not found|Loyiha topilmadi/i)).toHaveCount(0);

  // Navigate back to /projects and verify it appears under "My projects".
  await page.goto("/projects");
  await expect(page.getByText(/My projects|Loyihalarim/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test("legacy localStorage projects migrate automatically to IndexedDB", async ({ page }) => {
  await page.goto("/projects");

  // Seed a legacy localStorage project and reload.
  await page.evaluate(() => {
    const legacyProject = {
      format: "flutsketch",
      version: 1,
      id: "legacy-demo-1",
      name: "Legacy Migrated App",
      packageId: "com.example.legacy",
      updatedAt: Date.now(),
      screens: [
        {
          id: "scr1",
          name: "Main",
          title: "Main",
          root: { id: "root1", type: "column", name: "column1", props: {}, children: [] },
          variables: [],
          events: {},
        },
      ],
    };
    localStorage.setItem("fs.index.v1", JSON.stringify(["legacy-demo-1"]));
    localStorage.setItem("fs.project.legacy-demo-1", JSON.stringify(legacyProject));
  });

  await page.reload();
  await expect(page.getByText("Legacy Migrated App")).toBeVisible();

  // Confirm legacy keys were cleaned up and project now lives in IndexedDB.
  const migrated = await page.evaluate(async () => {
    const legacyLeft = localStorage.getItem("fs.project.legacy-demo-1");
    const inIdb = await new Promise<boolean>((resolve) => {
      const req = indexedDB.open("flutsketch_db", 1);
      req.onerror = () => resolve(false);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("projects", "readonly");
        const getReq = tx.objectStore("projects").get("legacy-demo-1");
        getReq.onsuccess = () => resolve(getReq.result?.name === "Legacy Migrated App");
        getReq.onerror = () => resolve(false);
      };
    });
    return { legacyLeft, inIdb };
  });

  expect(migrated.legacyLeft).toBeNull();
  expect(migrated.inIdb).toBe(true);
});

test("creating a blank new project opens editor with zero console or page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/projects");
  await page.getByRole("button", { name: /New project|Yangi loyiha/i }).first().click();
  await page.getByRole("button", { name: /Create|Yaratish/i }).click();
  await page.waitForURL(/\/editor\/[^/]+$/);

  // New projects open in Simple mode: its palette offers "Add to the page".
  await expect(page.getByText(/Add to the page|Sahifaga qo'shish/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("Simple mode hides technical tabs, supports Quick Actions, and switches cleanly to Pro", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/projects");
  // Header should have a single clean New project CTA.
  await expect(page.getByRole("button", { name: /New project|Yangi loyiha/i })).toHaveCount(1);
  await page.getByRole("button", { name: /New project|Yangi loyiha/i }).click();
  await page.getByRole("button", { name: /Create|Yaratish/i }).click();
  await page.waitForURL(/\/editor\/[^/]+$/);

  // Simple mode shows the plain palette and hides Logic/Code activity tabs.
  await expect(page.getByText(/Add to the page|Sahifaga qo'shish/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Logic$|^Mantiq$/i })).toHaveCount(0);

  // Switch to Pro mode via top mode bar and confirm Logic tab appears.
  await page.getByRole("tab", { name: /full studio/i }).click();
  await expect(page.getByRole("button", { name: /^Logic$|^Mantiq$/i })).toBeVisible();

  // Clicking AppBar in Page elements opens AppBar details in the right panel.
  await page.getByRole("button", { name: "AppBar", exact: true }).click();
  await expect(page.getByText(/Over the content|Kontent ustida/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test("CMS collection binds cleanly to ListView and { } data binder inserts {item.field}", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/projects");
  await page.getByRole("button", { name: /New project|Yangi loyiha/i }).click();
  await page.getByRole("button", { name: /Create|Yaratish/i }).click();
  await page.waitForURL(/\/editor\/[^/]+$/);
  await page.getByRole("tab", { name: /full studio/i }).click();

  // 1. Open Data & assets and create a Products CMS collection in 1 click.
  await page.getByRole("button", { name: /Data & assets|Ma'lumotlar va fayllar/i }).click();
  await page.getByRole("button", { name: /Products|Mahsulotlar/i }).click();
  await expect(page.getByRole("button", { name: /Add row|Qator qo'shish/i })).toBeVisible();

  // 2. Back to Design, add a ListView and bind its source to CMS · products.
  await page.getByRole("button", { name: /^Widgets$|^Widgetlar$/i }).click();
  await page.getByRole("button", { name: "ListView", exact: true }).first().click();
  const sourceSelect = page.locator("select").filter({ hasText: /CMS · products/i }).first();
  await sourceSelect.selectOption("products");

  // 3. Add a Text widget inside ListView and bind {item.title} via the { } button.
  await page.getByRole("button", { name: /^Text$|^Matn$/i }).first().click();
  await page.getByRole("button", { name: /Bind from CMS|CMS, API yoki o'zgaruvchidan ulash/i }).first().click();
  await page.getByRole("button", { name: /title \(text\)/i }).click();
  await expect(page.locator("aside textarea").first()).toHaveValue(/\{item\.title\}/);

  // 4. Select parent ListView, add multi-step On item tap Quick Actions (Open detail screen + Create detail screen + Vibrate).
  await page.getByRole("button", { name: /Select parent|Otani tanlash/i }).click();
  await expect(page.getByText(/On item tap|Element bosilganda/i)).toBeVisible();
  await page.getByRole("button", { name: /Add tap action|Bosish amalini qo'shish/i }).click();
  await page.getByRole("button", { name: /Open detail screen|Tafsilot ekranini ochish/i }).click();
  await page.getByRole("button", { name: /Create detail screen|Tafsilot ekranini yaratish/i }).click();
  await page.getByRole("button", { name: /Add another action|Yana amal qo'shish/i }).click();
  await page.getByRole("button", { name: /Vibrate|Tebranish/i }).click();
  await expect(page.getByText(/2\. Vibrate|2\. Tebranish/i)).toBeVisible();
  expect(errors).toEqual([]);
});
