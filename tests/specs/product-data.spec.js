// Product data from ERPLY-like attributes: dimension line and fact sheet from category-specific attributes,
// the THWEPO corner field linked to the corner attribute, required THWEPO fields, made-to-order lead time.
//
// Data: the fixture endpoint ?sawerna_test=pd_setup gives Aspen OE (sofa), Roland (bed) and Esto (table) global
// attributes like the dev server ("Diivani laius (cm)", "Voodi laius (cm)", "Laua laius (cm)", "Tellimise
// tarneaeg" …) and zero WooCommerce dimensions; pd_cleanup restores them. THWEPO is loaded per request with the
// cookie sawerna_test_thwepo=1 (no activation): corner field "diivaninurgapoolsus" (default "Vasakpoolne nurk"),
// a required field without default on sofas and "Nurga käelisus" (no corner attribute) on the bed.
// Desktop project only: the fixtures change shared data.
// Run: cd tests && npx playwright test product-data
const { test, expect } = require('@playwright/test');
const { watchErrors } = require('./helpers');

const ASPEN = '/product/nurgadiivan-aspen-oe/';
const ROLAND = '/product/pesukastiga-voodi-roland/';
const ESTO = '/product/tammepuidust-soogilaud-esto-180x90-cm/';
const BUY = '.sawerna-single-product__purchase .single_add_to_cart_button';
const CORNER_ROW = '[data-selector-row][data-attribute-key="pa_nurgapoolsus"]';

const normalize = (text) => String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

async function useThwepo(context, baseURL) {
	await context.addCookies([{ name: 'sawerna_test_thwepo', value: '1', url: baseURL }]);
}

async function open(page, url) {
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForFunction(() => window.SawernaProductSelection);
	await page.waitForTimeout(500);
}

// Visible fact sheet rows as [label, value].
async function facts(page) {
	return page.locator('[data-sawerna-facts] .sawerna-pp-facts__row:not([hidden])').evaluateAll((rows) => rows.map((row) => [
		(row.querySelector('dt') || {}).textContent || '',
		(row.querySelector('dd') || {}).textContent || '',
	].map((text) => text.replace(/\s+/g, ' ').trim())));
}

async function chooseOption(page, rowSelector, value) {
	const row = page.locator(rowSelector);
	if (!(await row.evaluate((el) => el.classList.contains('is-open')))) {
		await row.locator('[data-selector-toggle]').click();
	}
	await row.locator(`[data-selector-option][data-option-value="${value}"]`).click();
}

async function storeCart(page) {
	const response = await page.request.get('/wp-json/wc/store/v1/cart');
	expect(response.status()).toBe(200);
	return response.json();
}

// Extra field values of a cart line (THWEPO item data) as "name: value" strings.
const itemData = (item) => (item.item_data || []).map((data) => `${normalize(data.name || data.key)}: ${normalize(data.display || data.value)}`);
const variationData = (item) => (item.variation || []).map((data) => `${normalize(data.attribute)}: ${normalize(data.value)}`);

test.describe('product data', () => {
	test.beforeAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') {
			return;
		}
		const response = await request.get('/?sawerna_test=pd_setup');
		expect(response.status()).toBe(200);
		expect(['created', 'exists']).toContain((await response.json()).status);
	});

	test.afterAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') {
			return;
		}
		const response = await request.get('/?sawerna_test=pd_cleanup');
		expect(response.status()).toBe(200);
	});

	test.beforeEach(async ({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'Fixtures change shared product data: desktop project only');
	});

	test('dimension line comes from the category-specific attributes (sofa, bed, table)', async ({ page }) => {
		const errors = watchErrors(page);
		const expected = {
			[ASPEN]: '305 × 220 cm', // Diivani laius × Diivani nurgaosa sügavus (no height on the product).
			[ROLAND]: '140–180 × 210 cm', // Voodi laius (three widths) × Voodi pikkus; Voodi kõrgus is 0.
			[ESTO]: '90 × 180 × 75 cm', // Laua laius × Laua pikkus × Laua kõrgus.
		};
		for (const [url, line] of Object.entries(expected)) {
			await page.goto(url, { waitUntil: 'domcontentloaded' });
			await expect(page.locator('.sawerna-pp-dimension')).toHaveText(line);
		}

		// Menu product lists use the same resolver (footprint: width × corner depth / depth / length).
		const markup = '[sawerna_products ids="5475,2099,1154" layout="list" show_dimensions="yes" limit="3"]';
		const html = await (await page.request.get(`/?sawerna_test=blocks&markup=${encodeURIComponent(markup)}`)).text();
		const lines = [...html.matchAll(/sawerna-menu-product__dimensions">([^<]*)</g)].map((m) => normalize(m[1]));
		expect(lines.sort()).toEqual(['140–180 × 210 cm', '305 × 220 cm', '90 × 180 cm'].sort());
		expect(errors).toEqual([]);
	});

	test('zero dimensions are hidden', async ({ page }) => {
		// Aspen and Esto carry WooCommerce dimensions 0 × 0 × 0, Roland has "Voodi kõrgus (cm)" = 0.
		for (const url of [ASPEN, ROLAND, ESTO]) {
			await open(page, url);
			const line = normalize(await page.locator('.sawerna-pp-dimension').textContent());
			expect(line).not.toMatch(/(^|[^\d])0(\s|$)/);
			for (const [label, value] of await facts(page)) {
				expect(`${label}: ${value}`).not.toMatch(/(^|[^\d.,])0(\s*cm)?$/);
			}
		}
		await open(page, ROLAND);
		const bed = (await facts(page)).map(([label]) => label);
		expect(bed).not.toContain('Kõrgus');
		expect(bed).not.toContain('Voodi kõrgus (cm)');
	});

	test('fact sheet: short role labels, centimetres, no duplicates', async ({ page }) => {
		await open(page, ASPEN);
		const sofa = await facts(page);
		const labels = sofa.map(([label]) => label);
		expect(sofa).toEqual(expect.arrayContaining([
			['Laius', '305 cm'],
			['Sügavus', '101 cm'],
			['Nurgaosa sügavus', '220 cm'],
			['Pesukast', 'Jah'],
			['Tellimise tarneaeg', '4–6 nädalat'], // Other attributes keep showing.
		]));
		expect(labels).not.toContain('Diivani laius (cm)');
		expect(labels).not.toContain('Diivani nurgaosa sügavus (cm)');
		expect(new Set(labels).size).toBe(labels.length);

		await open(page, ESTO);
		expect(await facts(page)).toEqual(expect.arrayContaining([['Laius', '90 cm'], ['Pikkus', '180 cm'], ['Kõrgus', '75 cm']]));

		await open(page, ROLAND);
		expect(await facts(page)).toEqual(expect.arrayContaining([['Laius', '140 cm / 160 cm / 180 cm'], ['Pikkus', '210 cm']]));
	});

	test('THWEPO corner field: no own row, hidden input follows the corner attribute', async ({ page, context, baseURL }) => {
		const errors = watchErrors(page);
		await useThwepo(context, baseURL);
		await open(page, ASPEN);

		const inputs = page.locator('form.cart input[name="diivaninurgapoolsus"]');
		await expect(inputs).toHaveCount(2);
		await expect(page.locator('[data-selector-row][data-thwepo-group="diivaninurgapoolsus"]')).toHaveCount(0);
		await expect(page.locator('tr.diivaninurgapoolsus')).toBeHidden();
		const visibleLabels = await page.evaluate(() => Array.from(document.querySelectorAll('body *'))
			.filter((el) => el.children.length === 0 && el.textContent.includes('Vali nurga käelisus') && el.getClientRects().length > 0).length);
		expect(visibleLabels).toBe(0);

		// The field default ("Vasakpoolne nurk") is not a choice: empty while the corner is unselected.
		await expect(page.locator('select[name="attribute_pa_nurgapoolsus"]')).toHaveValue('');
		await expect(page.locator('form.cart input[name="diivaninurgapoolsus"]:checked')).toHaveCount(0);
		let state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(state.missingKey).toBe('pa_nurgapoolsus');

		await chooseOption(page, CORNER_ROW, 'parempoolne');
		await expect(page.locator('form.cart input[name="diivaninurgapoolsus"][value="Parempoolne nurk"]')).toBeChecked();
		await expect(page.locator('form.cart input[name="diivaninurgapoolsus"]:checked')).toHaveCount(1);

		await chooseOption(page, CORNER_ROW, 'vasakpoolne');
		await expect(page.locator('form.cart input[name="diivaninurgapoolsus"][value="Vasakpoolne nurk"]')).toBeChecked();
		await expect(page.locator('form.cart input[name="diivaninurgapoolsus"]:checked')).toHaveCount(1);

		state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(Object.keys(state.selections)).not.toContain('thwepo_diivaninurgapoolsus');
		expect(errors).toEqual([]);
	});

	test('required THWEPO fields without a default are not preselected', async ({ page, context, baseURL }) => {
		const errors = watchErrors(page);
		await useThwepo(context, baseURL);
		await open(page, ASPEN);

		const pillows = page.locator('[data-selector-row][data-thwepo-group="sawerna_test_kohustuslik"]');
		await expect(pillows).toHaveAttribute('data-required-choice', '1');
		await expect(pillows).toHaveClass(/is-empty/);
		await expect(page.locator('input[name="sawerna_test_kohustuslik"]:checked')).toHaveCount(0);

		await chooseOption(page, CORNER_ROW, 'parempoolne');
		const state = await page.evaluate(() => window.SawernaProductSelection.getState());
		expect(state.complete).toBe(false);
		expect(state.missingKey).toBe('thwepo_sawerna_test_kohustuslik');
		await expect(page.locator(BUY)).toHaveText('Vali tugipadjad');

		// Bed: "Nurga käelisus" without a corner attribute is the corner choice itself (required, never preselected);
		// optional THWEPO fields are not the first row either, so they start empty and wait for the customer.
		await open(page, ROLAND);
		const corner = page.locator('[data-selector-row][data-thwepo-group="sawerna_test_nurga_kaelisus"]');
		await expect(corner).toHaveAttribute('data-thwepo-corner', '1');
		await expect(corner).toHaveAttribute('data-required-choice', '1');
		await expect(page.locator('input[name="sawerna_test_nurga_kaelisus"]:checked')).toHaveCount(0);
		const firmness = page.locator('[data-selector-row][data-thwepo-group="voodi_jaikus"]');
		await expect(firmness).toHaveClass(/is-empty/);
		await expect(firmness).not.toHaveClass(/is-open/);
		await expect(page.locator('input[name="voodi_jaikus"]:checked')).toHaveCount(0);
		// Choosing it is required before adding: it becomes the missing row once the attributes are chosen.
		await chooseOption(page, '[data-selector-row][data-attribute-key="pa_kangas"]', await page.locator('[data-selector-row][data-attribute-key="pa_kangas"] [data-selector-option]:not([disabled])').first().getAttribute('data-option-value'));
		await expect.poll(async () => (await page.evaluate(() => window.SawernaProductSelection.getState())).missingKey).toBe('thwepo_voodi_jaikus');
		await expect(firmness).toHaveClass(/is-open/);
		expect(errors).toEqual([]);
	});

	test('add to cart works and the cart line carries the chosen corner', async ({ page, context, baseURL }) => {
		test.setTimeout(120_000);
		const errors = watchErrors(page);
		await useThwepo(context, baseURL);
		await open(page, ASPEN);

		await chooseOption(page, CORNER_ROW, 'parempoolne');
		await chooseOption(page, '[data-selector-row][data-thwepo-group="sawerna_test_kohustuslik"]', 'Kaks patja');
		await expect(page.locator(BUY)).toHaveText('Lisa ostukorvi');
		await expect.poll(() => page.evaluate(() => window.SawernaProductSelection.getState().complete)).toBe(true);

		const added = page.waitForResponse((r) => r.request().method() === 'POST' && (r.url().includes('wc-ajax=add_to_cart') || r.url().includes('/product/')));
		await page.locator(BUY).click();
		expect((await added).status()).toBeLessThan(400);
		// Let the mini cart refresh finish: a parallel fragments request would save an older session over ours.
		await page.waitForLoadState('networkidle');

		let cart = await storeCart(page);
		expect(cart.items).toHaveLength(1);
		expect(variationData(cart.items[0])).toEqual(expect.arrayContaining([expect.stringMatching(/: Parempoolne$/)]));
		expect(itemData(cart.items[0])).toEqual(expect.arrayContaining(['Vali nurga käelisus: Parempoolne nurk', 'Vali tugipadjad: Kaks patja']));

		// Server side the linked value follows the variation, whatever the request carries: a stale value and a
		// missing value both end up as the chosen corner, and THWEPO's required check passes.
		for (const tamper of ['Vasakpoolne nurk', null]) {
			const status = await page.evaluate(async (value) => {
				const form = document.querySelector('form.variations_form');
				const data = new FormData(form);
				if (value === null) {
					data.delete('diivaninurgapoolsus');
				} else {
					data.set('diivaninurgapoolsus', value);
				}
				const response = await fetch(form.getAttribute('action') || window.location.href, { method: 'POST', body: data, credentials: 'same-origin' });
				return response.status;
			}, tamper);
			expect(status).toBeLessThan(400);
		}
		cart = await storeCart(page);
		const quantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);
		expect(quantity).toBe(3);
		for (const item of cart.items) {
			expect(variationData(item)).toEqual(expect.arrayContaining([expect.stringMatching(/: Parempoolne$/)]));
			expect(itemData(item)).toContain('Vali nurga käelisus: Parempoolne nurk');
		}
		expect(errors).toEqual([]);
	});

	test('made to order: unmanaged in-stock variation shows "Tellimisel" with the attribute lead time', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, ROLAND);
		await expect(page.locator('[data-sawerna-availability-text]')).toHaveText('Tellimisel · 6–8 nädalat');

		// Variation 2100 (140 × 200, Hygge 11): stock status "Laos", stock management off, no own lead time.
		const variations = await page.locator('form.variations_form').evaluate((form) => JSON.parse(form.getAttribute('data-product_variations') || '[]'));
		const unmanaged = variations.find((v) => v.variation_id === 2100);
		expect(unmanaged).toBeTruthy();
		expect(unmanaged.is_in_stock).toBe(true);
		expect(unmanaged.sawerna_availability).toMatchObject({ status: 'order', text: 'Tellimisel · 6–8 nädalat' });
		for (const variation of variations.filter((v) => v.is_in_stock)) {
			expect(variation.sawerna_availability.text).toBe('Tellimisel · 6–8 nädalat');
		}
		expect(errors).toEqual([]);
	});

	test('managed stock with quantity above zero stays "Laos" despite a lead time', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, ESTO);
		await expect(page.locator('[data-sawerna-availability-text]')).toHaveText(/^Laos( · .+)?$/);
		await expect(page.locator('[data-sawerna-availability]')).toHaveClass(/is-instock/);
		expect(errors).toEqual([]);
	});
});
