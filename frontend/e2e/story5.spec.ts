import { test, expect, Page } from "@playwright/test";
import { BASE_URL, API_URL, dismissModal } from "./helper";

// POSTCARD JOURNEYS
//
// Public map
// 1. "Postcard Journeys" lists the postcard with its route summary
// 2. clicking the postcard draws its S and E pins and the dashed route
// 3. "Back" returns the panel to "Choose what to explore"
//
// Admin journey editor
// 4. searching a card number loads its saved journey
// 5. searching a number no card has shows an error
// 6. editing a stop and saving updates the database
//
// The CI seed has cards but no journeys, so every test first saves a known
// journey on seeded postcard 951 through PUT /api/map/journeys/951.

const ADMIN_EMAIL = "test.admin@gmail.com";
const ADMIN_PASSWORD = "hello1234";
const CARD_NUMBER = 951;

// Coordinates are [x, y] pixels on the 1910 map
const cityXToLondon = {
    journey: {
        start: { country: "The Netherlands", city: "cityX", coordinates: [520, 172] },
        end: { country: "England", city: "London", coordinates: [498, 178] },
    },
    isLocal: false,
};

async function loginAsAdmin(page: Page) {
    await page.goto(`${BASE_URL}/admin/login`);
    await page.locator('input[type="text"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(`${BASE_URL}/admin/dashboard`, { timeout: 30000 });
}

// page.request shares the logged-in page's cookies, which the PUT needs
async function saveKnownJourney(page: Page) {
    const res = await page.request.put(`${API_URL}/api/map/journeys/${CARD_NUMBER}`, {
        data: cityXToLondon,
        headers: { "Content-Type": "application/json" },
    });
    expect(res.status()).toEqual(200);
}

test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await saveKnownJourney(page);
});

test.describe("Public map : Postcard Journeys", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(`${BASE_URL}/map`);
        await dismissModal(page);
        await expect(page.locator('[data-testid="empire-selector-title"]')).toBeVisible({ timeout: 10000 });
        await page.locator('[data-testid="map-view-select"]').selectOption("journeys");
    });

    test("lists the postcard with its route summary", async ({ page }) => {
        const list = page.locator('[data-testid="journey-list"]');

        await expect(list.getByText(`postcard #${CARD_NUMBER}`)).toBeVisible({ timeout: 10000 });
        await expect(list.getByText("The Netherlands → England")).toBeVisible();
    });

    test("draws the S and E pins and the dashed route when the postcard is clicked", async ({ page }) => {
        await page.getByRole("button", { name: new RegExp(`postcard #${CARD_NUMBER}`) }).click();

        // the pins are SVG teardrops with the letter in the head
        await expect(page.locator(".leaflet-marker-icon text", { hasText: "S" })).toBeVisible({ timeout: 10000 });
        await expect(page.locator(".leaflet-marker-icon text", { hasText: "E" })).toBeVisible();

        // the route is a thin white dashed line over a faint dark edge
        await expect(page.locator('path.leaflet-interactive[stroke-dasharray="6 6"]').first()).toBeVisible();

        await expect(page.getByRole("link", { name: "Open postcard →" })).toHaveAttribute(
            "href",
            new RegExp(`/cards/postcards/`),
        );
    });

    test('"Back" returns the panel to "Choose what to explore"', async ({ page }) => {
        await page.getByRole("button", { name: "← Back" }).click();

        await expect(page.locator('[data-testid="empire-selector-container"]')).toHaveCSS("opacity", "1", {
            timeout: 10000,
        });
        await expect(page.locator('[data-testid="map-view-select"]')).toHaveValue("");
    });
});

test.describe("Admin : Journey Editor", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(`${BASE_URL}/admin/journeys`);
        await expect(page.getByText("Journey Editor")).toBeVisible({ timeout: 30000 });
    });

    test("searching a card number loads its saved journey", async ({ page }) => {
        await page.getByLabel("Card number").fill(String(CARD_NUMBER));
        await page.getByRole("button", { name: "Search" }).click();

        await expect(page.getByText(`Postcard #${CARD_NUMBER}`)).toBeVisible({ timeout: 10000 });
        await expect(page.getByLabel("City (optional)").first()).toHaveValue("cityX");
        await expect(page.getByLabel("City (optional)").last()).toHaveValue("London");
    });

    test("searching a number no card has shows an error", async ({ page }) => {
        await page.getByLabel("Card number").fill("99999");
        await page.getByRole("button", { name: "Search" }).click();

        await expect(page.getByText("No card with number 99999")).toBeVisible({ timeout: 10000 });
    });

    test("editing a stop and saving updates the database", async ({ page }) => {
        await page.getByLabel("Card number").fill(String(CARD_NUMBER));
        await page.getByRole("button", { name: "Search" }).click();
        await expect(page.getByLabel("City (optional)").first()).toHaveValue("cityX", { timeout: 10000 });

        await page.getByLabel("City (optional)").first().fill("Amsterdam");
        await page.getByRole("button", { name: "Save" }).click();
        await expect(page.getByText("Saved")).toBeVisible({ timeout: 10000 });

        const res = await page.request.get(`${API_URL}/api/map/journeys/${CARD_NUMBER}`);
        const card = await res.json();
        expect(card.journey.start.city).toEqual("Amsterdam");
        expect(card.journey.end.city).toEqual("London");
    });
});
