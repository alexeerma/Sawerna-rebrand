// Single product option rows: preselection, required corner choice, missing-choice guidance, no-JS fallback.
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

test.describe('product option rows', () => {
	for (const url of PRESELECT) {
		test(`preselects an orderable variation: ${url}`, async ({ page }, testInfo) => {
			const errors = watchErrors(page);
			await open(page, url);
			const state = await page.evaluate(() => window.SawernaProductSelection.getState());
			expect(state.complete).toBe(true);
			expect(state.variationId).toBeGreaterThan(0);
			expect(Object.keys(state.selections).length).toBeGreaterThan(0);
			await expect(page.locator('.single_add_to_cart_button')).toHaveText('Lisa ostukorvi');
			// Native form is hidden once JS runs; rows are shown, first row open.
			await expect(page.locator('.sawerna-single-product__purchase table.variations')).not.toBeInViewport();
			await expect(page.locator('[data-selector-row].is-open')).toHaveCount(1);
			await shot(page, 'preselect-' + url.split('/')[2], testInfo);
			expect(errors).toEqual([]);
		});
	}

	test('corner stays unselected, guidance replaces alert, then adds once', async ({ page }, testInfo) => {
		const errors = watchErrors(page);
		const dialogs = [];
		page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
		await open(page, CORNER);

		const corner = page.locator('[data-selector-row][data-attribute-key="pa_diivani-nurk"]');
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('');
		await expect(page.locator('select[name="attribute_pa_kangas"]')).not.toHaveValue('');
		await expect(corner).toHaveClass(/is-empty/);
		const button = page.locator('.single_add_to_cart_button');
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
		await unavailable.click();
		await expect(page.locator(`select[name="attribute_${key}"]`)).toHaveValue(value);
		await expect(page.locator('select[name="attribute_pa_diivani-nurk"]')).toHaveValue('parempoolne');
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

		// Plain form submit adds the chosen variation (server-side validation still applies).
		await corner.selectOption('parempoolne');
		await Promise.all([page.waitForNavigation(), page.locator('.single_add_to_cart_button').click()]);
		await expect(page.locator('.woocommerce-message, .woocommerce-notices-wrapper').first()).toContainText(/ostukorvi/i);
	});
});
