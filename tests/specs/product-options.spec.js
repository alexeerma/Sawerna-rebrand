// Single product option rows: first-row preselection, required corner choice, missing-choice guidance, no-JS fallback.
// Run: cd tests && npx playwright test product-options
const { test, expect } = require('@playwright/test');
const path = require('path');
const { watchErrors } = require('./helpers');

const SHOTS = process.env.SHOTS_DIR || '';
const shot = async (page, name, testInfo) => {
	if (SHOTS) {
		await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-${name}.png`), fullPage: false });
	}
};

const CORNER = '/product/testi-diivan-variatsioonidega/';
const PRESELECT = ['/product/kontinentaalvoodi-osel/', '/product/pesukastiga-voodi-tommy-2/'];

async function open(page, url) {
	await page.addInitScript(() => {
		window.__selectionEvents = [];
		document.addEventListener('sawerna:selection-change', (e) => window.__selectionEvents.push(e.detail));
	});
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForFunction(() => window.SawernaProductSelection && window.__selectionEvents.length > 0);
	await page.waitForTimeout(500);
}

// Only the first option row is preselected (client): it is open and chosen; every other row is closed and empty
// until the customer chooses it, then the next empty row opens.
const BUY = '.sawerna-single-product__purchase .single_add_to_cart_button';
const interactiveRows = (page) => page.locator('[data-selector-row]:has([data-selector-toggle])');
const getState = (page) => page.evaluate(() => window.SawernaProductSelection.getState());
const firstChoice = (row) => row.locator('[data-selector-option]:not([disabled]):not(.is-unavailable)').first();

async function openRow(row) {
	if (!(await row.evaluate((el) => el.classList.contains('is-open')))) {
		await row.locator('[data-selector-toggle]').click();
	}
}

test.describe('product option rows', () => {
	for (const url of PRESELECT) {
		test(`first row open and preselected, every other row closed and empty: ${url}`, async ({ page }, testInfo) => {
			const errors = watchErrors(page);
			await open(page, url);
			const rows = interactiveRows(page);
			const count = await rows.count();
			expect(count).toBeGreaterThan(1);

			const first = rows.first();
			await expect(first).toHaveClass(/is-open/);
			await expect(first).not.toHaveClass(/is-empty/);
			await expect(first.locator('[data-selector-option][aria-pressed="true"]')).toHaveCount(1);
			await expect(page.locator(`select[name="${await first.getAttribute('data-attribute-name')}"]`)).not.toHaveValue('');

			for (let i = 1; i < count; i++) {
				const row = rows.nth(i);
				await expect(row).not.toHaveClass(/is-open/);
				await expect(row).toHaveClass(/is-empty/);
				await expect(row.locator('[data-selector-panel-for]')).toBeHidden();
				await expect(row.locator('[data-selector-option][aria-pressed="true"]')).toHaveCount(0);
				await expect(page.locator(`select[name="${await row.getAttribute('data-attribute-name')}"]`)).toHaveValue('');
			}
			await expect(page.locator('[data-selector-row].is-open')).toHaveCount(1);

			// Not complete: the button asks for the next row, the price is one price or "alates X", never a range.
			const state = await getState(page);
			expect(state.complete).toBe(false);
			expect(state.variationId).toBeNull();
			expect(state.missingKey).toBe(await rows.nth(1).getAttribute('data-attribute-key'));
			expect(Object.keys(state.selections)).toContain(await first.getAttribute('data-attribute-key'));
			await expect(page.locator(BUY)).toHaveText(state.missingText);
			const price = (await page.locator('[data-single-product-price]').textContent()).replace(/\s+/g, ' ').trim();
			expect(price).toMatch(/\d/);
			expect(price).not.toMatch(/\d\s*[–-]\s*\d/);
			// Native form is hidden once JS runs.
			await expect(page.locator('.sawerna-single-product__purchase table.variations')).not.toBeInViewport();
			await shot(page, 'preselect-' + url.split('/')[2], testInfo);
			expect(errors).toEqual([]);
		});
	}

	test('add to cart waits until every row is chosen, the next empty row opens, then adds once', async ({ page }) => {
		const errors = watchErrors(page);
		const dialogs = [];
		page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
		const adds = [];
		page.on('request', (r) => { if (r.url().includes('wc-ajax=add_to_cart')) adds.push(r.url()); });
		await open(page, PRESELECT[0]);
		const rows = interactiveRows(page);
		const count = await rows.count();
		const button = page.locator(BUY);

		for (let i = 1; i < count; i++) {
			const row = rows.nth(i);
			const key = await row.getAttribute('data-attribute-key');
			const state = await getState(page);
			expect(state.complete).toBe(false);
			expect(state.missingKey).toBe(key);
			await expect(button).toHaveText(state.missingText);

			// Pressing the button does not add: the missing row opens with its hint.
			await button.click();
			await expect(row).toHaveClass(/is-open/);
			await expect(row.locator('[data-selector-hint]')).toBeVisible();
			expect(adds.length).toBe(0);

			await firstChoice(row).click();
			await expect(row).not.toHaveClass(/is-empty/);
			if (i < count - 1) {
				await expect(rows.nth(i + 1)).toHaveClass(/is-open/);
			}
		}

		await expect(button).toHaveText('Lisa ostukorvi');
		await expect.poll(async () => (await getState(page)).complete).toBe(true);
		const response = page.waitForResponse((r) => r.url().includes('wc-ajax=add_to_cart'));
		await button.click();
		expect((await response).status()).toBe(200);
		await page.waitForTimeout(500);
		expect(adds.length).toBe(1);
		expect(dialogs).toEqual([]);
		expect(errors).toEqual([]);
	});

	test('URL parameter preselects a later row, the first row stays chosen', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, CORNER + '?attribute_pa_jalad=jalg-1-pilt');
		await expect(page.locator('select[name="attribute_pa_jalad"]')).toHaveValue('jalg-1-pilt');
		await expect(page.locator('select[name="attribute_pa_kangas"]')).not.toHaveValue('');
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('');
		await expect(page.locator('[data-selector-row][data-attribute-key="pa_jalad"]')).not.toHaveClass(/is-empty/);
		await expect(page.locator('[data-selector-row][data-attribute-key="pa_kangas"]')).toHaveClass(/is-open/);
		await expect(page.locator('[data-selector-row].is-open')).toHaveCount(1);
		expect((await getState(page)).missingKey).toBe('pa_diivani-nurk');
		expect(errors).toEqual([]);
	});

	test('corner stays unselected, guidance replaces alert, then adds once', async ({ page }, testInfo) => {
		const errors = watchErrors(page);
		const dialogs = [];
		page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
		await open(page, CORNER);

		const corner = page.locator('[data-selector-row][data-attribute-key="pa_diivani-nurk"]');
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('');
		await expect(page.locator('select[name="attribute_pa_kangas"]')).not.toHaveValue('');
		await expect(corner).toHaveClass(/is-empty/);
		await expect(corner).not.toHaveClass(/is-open/);
		const button = page.locator('.single_add_to_cart_button');
		// Legs (second row) come first; choosing them opens the corner row.
		const legs = page.locator('[data-selector-row][data-attribute-key="pa_jalad"]');
		await expect(legs).toHaveClass(/is-empty/);
		await openRow(legs);
		await legs.locator('[data-selector-option][data-option-value="jalg-2-pilt"]').click();
		await expect(corner).toHaveClass(/is-open/);
		await expect(button).toHaveText('Vali diivani nurk');

		let state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(state).toMatchObject({ complete: false, missingKey: 'pa_diivani-nurk', missingLabel: 'diivani nurk' });

		// Close the row, then press the buy button: row reopens, hint shows, focus moves to options.
		await corner.locator('[data-selector-toggle]').click();
		await expect(corner).not.toHaveClass(/is-open/);
		const adds = [];
		page.on('request', (r) => { if (r.url().includes('wc-ajax=add_to_cart')) adds.push(r.url()); });
		await button.click();
		await expect(corner).toHaveClass(/is-open/);
		await expect(corner.locator('[data-selector-hint]')).toBeVisible();
		await expect(corner.locator('[data-selector-panel-for]')).toHaveAttribute('aria-describedby', /hint/);
		const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-attribute-key'));
		expect(focused).toBe('pa_diivani-nurk');
		await shot(page, 'corner-missing', testInfo);
		expect(adds.length).toBe(0);
		expect(dialogs).toEqual([]);

		// Choose a corner: hint goes, button restores, variation found.
		await corner.locator('[data-selector-option]:not([disabled])').first().click();
		await expect(button).toHaveText('Lisa ostukorvi');
		await expect(corner.locator('[data-selector-hint]')).toBeHidden();
		await expect(corner.locator('[aria-pressed="true"]')).toHaveCount(1);
		state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(state.complete).toBe(true);
		expect(state.selections['pa_diivani-nurk']).toBeTruthy();
		const last = await page.evaluate(() => window.__selectionEvents[window.__selectionEvents.length - 1]);
		expect(last.complete).toBe(true);
		await shot(page, 'corner-chosen', testInfo);

		const response = page.waitForResponse((r) => r.url().includes('wc-ajax=add_to_cart'));
		await button.click();
		expect((await response).status()).toBe(200);
		await page.waitForTimeout(500);
		expect(adds.length).toBe(1);
		expect(dialogs).toEqual([]);
		expect(errors).toEqual([]);
	});

	test('URL parameter wins over preselection', async ({ page }) => {
		await open(page, CORNER + '?attribute_pa_diivani-nurk=vasakpoolne&attribute_pa_kangas=kangas-1-pilt');
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('vasakpoolne');
		await expect(page.locator('select[name="attribute_pa_kangas"]')).toHaveValue('kangas-1-pilt');
	});

	test('choosing a value that does not fit keeps it and adapts the other choices', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, CORNER + '?attribute_pa_diivani-nurk=parempoolne');
		const unavailable = page.locator('[data-selector-option].is-unavailable').first();
		if (!(await unavailable.count())) {
			test.skip(true, 'no non-combinable option on this product');
		}
		const key = await unavailable.getAttribute('data-attribute-key');
		const value = await unavailable.getAttribute('data-option-value');
		const row = page.locator(`[data-selector-row][data-attribute-key="${key}"]`);
		if ((await row.getAttribute('class')).indexOf('is-open') === -1) {
			await row.locator('[data-selector-toggle]').click();
		}
		const empty = await page.locator('[data-selector-row].is-empty').evaluateAll((els) => els.map((el) => el.getAttribute('data-attribute-key')));
		await unavailable.click();
		await expect(page.locator(`select[name="attribute_${key}"]`)).toHaveValue(value);
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('parempoolne');
		// Rows the customer has not chosen yet stay empty; choosing them completes the selection.
		for (const other of empty.filter((k) => k !== key)) {
			await expect(page.locator(`select[name="attribute_${other}"]`)).toHaveValue('');
		}
		for (let guard = 0; guard < 5; guard++) {
			const missing = (await getState(page)).missingKey;
			if (!missing) break;
			const row = page.locator(`[data-selector-row][data-attribute-key="${missing}"]`);
			await openRow(row);
			await firstChoice(row).click();
		}
		await expect.poll(() => page.evaluate(() => window.SawernaProductSelection.getState().complete)).toBe(true);
		expect(errors).toEqual([]);
	});

	test('simple product is unaffected', async ({ page }, testInfo) => {
		const errors = watchErrors(page);
		await open(page, '/product/padi-aloe-vera-50x60-cm/');
		const state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(state).toMatchObject({ complete: true, missingKey: null, selections: {} });
		await expect(page.locator('.single_add_to_cart_button')).toHaveText('Lisa ostukorvi');
		await shot(page, 'simple', testInfo);
		expect(errors).toEqual([]);
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('native WooCommerce form stays usable', async ({ page }, testInfo) => {
		await page.goto(CORNER, { waitUntil: 'load' });
		await expect(page.locator('[data-product-attribute-selectors]')).toBeHidden();
		const corner = page.locator('select[name="attribute_pa_diivani-nurk"]');
		await expect(corner).toBeVisible();
		await expect(corner).toHaveValue('');
		await expect(page.locator('select[name="attribute_pa_kangas"]')).not.toHaveValue('');
		await corner.scrollIntoViewIfNeeded();
		await shot(page, 'nojs', testInfo);

		// Only the first attribute is preselected: legs and corner wait for the customer.
		await expect(page.locator('select[name="attribute_pa_jalad"]')).toHaveValue('');
		// Plain form submit adds the chosen variation (server-side validation still applies).
		await page.locator('select[name="attribute_pa_jalad"]').selectOption('jalg-2-pilt');
		await corner.selectOption('parempoolne');
		await Promise.all([page.waitForNavigation(), page.locator('.single_add_to_cart_button').click()]);
		await expect(page.locator('.woocommerce-message, .woocommerce-notices-wrapper').first()).toContainText(/ostukorvi/i);
	});
});
