const { test, expect } = require("@playwright/test");

const STORAGE_KEY = "laesespillet-v1";

function seedProgress(progress) {
  return `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(progress))});`;
}

test("forsiden viser området med hjem, butik og 4 historie-steder", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 0 mønter");
  await expect(page.locator(".player-card")).toContainText("Mit hjem");
  await expect(page.locator(".player-avatar")).toHaveText("🚶");
  await expect(page.locator("#btn-shop")).toContainText("Butikken");
  await expect(page.locator(".story-card")).toHaveCount(4);
  await expect(page.locator(".story-card").first()).toContainText("Katten Mia");
  await expect(page.locator(".owned-items")).toContainText("Ingen ting endnu");
});

test("læs en sætning med Skriv: tjen 3 mønter der flyver i pungen", async ({ page }) => {
  await page.goto("/");
  await page.locator(".story-card").first().click();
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

test("butikken: køb slik med mønter og se det ved hjemmet", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 10, owned: [] }));
  await page.goto("/");
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 10 mønter");

  await page.locator("#btn-shop").click();
  await expect(page.locator("#screen-shop.active")).toBeVisible();
  await expect(page.locator("#shop-coins")).toHaveText("🪙 10");
  await expect(page.locator(".shop-item")).toHaveCount(10);

  await page.locator(".shop-item").first().click();
  await expect(page.locator("#shop-feedback")).toContainText("Du købte 🍭 Slik");
  await expect(page.locator("#shop-coins")).toHaveText("🪙 6");

  await page.locator("#btn-shop-back").click();
  await expect(page.locator("#total-coins")).toHaveText("👛 🪙 6 mønter");
  await expect(page.locator("#owned-items")).toContainText("🍭");
});

test("butikken: besked når der ikke er nok mønter", async ({ page }) => {
  await page.addInitScript(seedProgress({ stories: {}, coins: 2, owned: [] }));
  await page.goto("/");
  await page.locator("#btn-shop").click();

  await page.locator(".shop-item").last().click();
  await expect(page.locator("#shop-feedback")).toContainText("Ikke nok mønter");
  await expect(page.locator("#shop-coins")).toHaveText("🪙 2");
});
