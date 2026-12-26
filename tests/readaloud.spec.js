const { test, expect } = require("@playwright/test");

const STORAGE_KEY = "laesespillet-v1";

function seedProgress(progress) {
  return `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(progress))});`;
}

// Fang uncaught exceptions (pageerror) i hver test — en fejlslagen side fejler testen
let pageErrors = [];

test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err));
});

test.afterEach(async () => {
  expect(pageErrors.map(e => String(e))).toEqual([]);
});

test("alle ruter loader uden uncaught page errors", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#screen-home.active")).toBeVisible();
  await expect(page.locator("#shelf .book")).toHaveCount(4);

  await page.goto("/#/butik");
  await expect(page.locator("#screen-shop.active")).toBeVisible();

  await page.goto("/#/historie/0");
  await expect(page.locator("#screen-story.active")).toBeVisible();

  await page.goto("/#/historie/3");
  await expect(page.locator("#screen-story.active")).toBeVisible();

  await page.goto("/#/");
  await expect(page.locator("#screen-home.active")).toBeVisible();
});

test("forsiden viser reolen med 4 bøger, pung og butik", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 0 mønter");
  await expect(page.locator("#btn-shop")).toContainText("Butikken");
  await expect(page.locator("#shelf .book")).toHaveCount(4);
  await expect(page.locator("#shelf .book").first()).toContainText("Katten Mia");
  await expect(page.locator("#sticker-tray-wrap")).toBeHidden();
});

test("læs en sætning med Skriv: tjen 3 mønter der flyver i pungen", async ({ page }) => {
  await page.goto("/");
  await page.locator("#shelf .book").first().click();
  await expect(page.locator("#story-title")).toHaveText("Katten Mia");
  await expect(page.locator("#coin-purse")).toBeVisible();
  await expect(page.locator("#purse-count")).toHaveText("0");

  await page.locator("#btn-type").click();
  await page.locator("#typing-input").fill("Mia er en lille kat.");
  await page.locator("#btn-type-ok").click();

  await expect(page.locator(".coin-fly")).toHaveCount(1);
  await expect(page.locator("#feedback")).toContainText("+3 🪙");
  await expect(page.locator(".sentence.done")).toHaveCount(1);
  await expect(page.locator("#purse-count")).toHaveText("3");

  await page.locator("#btn-back").click();
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 3 mønter");
});

test("butikken: køb et klistermærke og dekorér en bog på reolen med det", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 10, owned: [], ownedCovers: [], stickers: {}, covers: {} }));
  await page.goto("/");
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 10 mønter");

  await page.locator("#btn-shop").click();
  await expect(page.locator("#screen-shop.active")).toBeVisible();
  await expect(page.locator("#shop-coins")).toHaveText("🪙 10");
  await expect(page.locator("#sticker-grid .shop-item")).toHaveCount(10);
  await expect(page.locator("#cover-grid .shop-item")).toHaveCount(4);

  await page.locator("#sticker-grid .shop-item").first().click();
  await expect(page.locator("#shop-feedback")).toContainText("Du købte klistermærket ⭐ Stjerne");
  await expect(page.locator("#shop-coins")).toHaveText("🪙 6");

  await page.locator("#btn-shop-back").click();
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 6 mønter");
  await expect(page.locator("#sticker-tray-wrap")).toBeVisible();
  await expect(page.locator("#sticker-tray .tray-chip")).toHaveCount(1);

  await page.locator("#sticker-tray .tray-chip").first().click();
  await expect(page.locator("#decorate-hint")).toBeVisible();
  await page.locator("#shelf .book").first().click();
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveText("⭐");
});

test("dekorér: klik på et klistermærke på bogen for at tage det af igen", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: ["⭐"], ownedCovers: [], stickers: { "katten-mia": ["⭐"] }, covers: {} }));
  await page.goto("/");
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveText("⭐");
  await page.locator("#shelf .book").first().locator(".book-sticker").click();
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveCount(0);
});

test("butikken: køb et bogomslag og læg mønsteret på en bog", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 20, owned: [], ownedCovers: [], stickers: {}, covers: {} }));
  await page.goto("/");
  await page.locator("#btn-shop").click();

  await page.locator("#cover-grid .shop-item").first().click();
  await expect(page.locator("#shop-feedback")).toContainText("Du købte bogomslaget Striber");
  await expect(page.locator("#shop-coins")).toHaveText("🪙 14");

  await page.locator("#btn-shop-back").click();
  await expect(page.locator("#sticker-tray .tray-chip")).toHaveCount(1);
  await page.locator("#sticker-tray .tray-chip").first().click();
  await page.locator("#shelf .book").first().click();
  await expect(page.locator("#shelf .book").first()).toHaveClass(/cover-stripes/);
});

test("butikken: besked når der ikke er nok mønter", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 2, owned: [], ownedCovers: [], stickers: {}, covers: {} }));
  await page.goto("/");
  await page.locator("#btn-shop").click();

  await page.locator("#sticker-grid .shop-item").last().click();
  await expect(page.locator("#shop-feedback")).toContainText("Ikke nok mønter");
  await expect(page.locator("#shop-coins")).toHaveText("🪙 2");
});

test("drag'n'drop: træk et klistermærke fra bakken og slip det på en bog", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: ["⭐"], ownedCovers: [], stickers: {}, covers: {} }));
  await page.goto("/");
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveCount(0);

  await page.locator("#sticker-tray .tray-chip").first().dragTo(page.locator("#shelf .book").first());
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveText("⭐");
});

test("drag'n'drop: træk et bogomslag fra bakken og slip det på en bog", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: [], ownedCovers: ["stripes"], stickers: {}, covers: {} }));
  await page.goto("/");
  await expect(page.locator("#shelf .book").first()).not.toHaveClass(/cover-stripes/);

  await page.locator("#sticker-tray .tray-chip").first().dragTo(page.locator("#shelf .book").first());
  await expect(page.locator("#shelf .book").first()).toHaveClass(/cover-stripes/);
});

test("drag'n'drop: træk et klistermærke fra én bog over på en anden", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: ["⭐"], ownedCovers: [], stickers: { "katten-mia": ["⭐"], "hunden-max": [] }, covers: {} }));
  await page.goto("/");
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveText("⭐");

  await page.locator("#shelf .book").first().locator(".book-sticker").dragTo(page.locator("#shelf .book").nth(1));
  await expect(page.locator("#shelf .book").first().locator(".book-sticker")).toHaveCount(0);
  await expect(page.locator("#shelf .book").nth(1).locator(".book-sticker")).toHaveText("⭐");
});

test("bog med omslag viser sample af mønsteret under dekorationerne", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: ["⭐"], ownedCovers: ["dots"], stickers: { "katten-mia": ["⭐"] }, covers: { "katten-mia": "dots" } }));
  await page.goto("/");
  const book = page.locator("#shelf .book").first();
  await expect(book.locator(".book-sticker")).toHaveText("⭐");
  const sample = book.locator(".book-cover-sample .cover-preview");
  await expect(sample).toBeVisible();
  await expect(sample).toHaveClass(/cover-dots/);

  // Sample viser faktisk mønsteret (ikke en tom boks)
  const sampleBg = await sample.evaluate(el => getComputedStyle(el).backgroundImage);
  expect(sampleBg).not.toBe("none");

  // Sample ligger under dekorationerne i bogens DOM-rækkefølge
  const order = await book.evaluate(b => Array.from(b.children).map(c => c.className));
  expect(order.indexOf("book-cover-sample")).toBeGreaterThan(order.indexOf("book-stickers"));
});

test("bakke: omslag-chip viser mønster-sample og er ikke selv et mønster", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 0, owned: [], ownedCovers: ["stripes"], stickers: {}, covers: {} }));
  await page.goto("/");
  const chip = page.locator("#sticker-tray .tray-chip").first();
  await expect(chip).not.toHaveClass(/cover-/);
  const preview = chip.locator(".chip-preview");
  await expect(preview).toHaveClass(/cover-stripes/);
  const previewBg = await preview.evaluate(el => getComputedStyle(el).backgroundImage);
  expect(previewBg).not.toBe("none");
});
