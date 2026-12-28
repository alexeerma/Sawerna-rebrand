// Product page extras (stage 1): sticky bar, contact panel, measurements, sale badge, fabric help.
// Run: cd tests && npx playwright test product-extras
// Full-page screenshots: SHOTS_DIR=/abs/dir npx playwright test product-extras -g screenshots
const { test, expect } = require('@playwright/test');
const path = require('path');
const { watchErrors, settle } = require('./helpers');

const SHOTS = process.env.SHOTS_DIR || '';
const OSEL = '/product/kontinentaalvoodi-osel/';
const CORNER = '/product/testi-diivan-variatsioonidega/';
const PILLOW = '/product/padi-aloe-vera-50x60-cm/';
const FABRIC = '/product/diivan-catania-kangaga/';
const ASPEN = '/product/nurgadiivan-aspen/';

async function open(page, url) {
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForFunction(() => window.SawernaProductSelection && typeof window.SawernaProductSelection.getState === 'function');
	await page.waitForTimeout(600);
}

const noOverflow = async (page) => {
	const diff = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(diff).toBeLessThanOrEqual(0);
};

test.describe('product page extras', () => {
	test('sticky bar shows after scrolling past the buy button and hides when it is visible', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile', 'mobile only');
		const errors = watchErrors(page);
		await open(page, OSEL);
		const bar = page.locator('[data-sawerna-sticky-bar]');
		const button = page.locator('.sawerna-single-product__purchase .single_add_to_cart_button');

		await button.scrollIntoViewIfNeeded();
		await page.waitForTimeout(300);
		await expect(bar).toBeHidden();

		const below = await button.evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY + 400);
		await page.evaluate((y) => window.scrollTo(0, y), below);
		await expect(bar).toBeVisible();
		// Only the first row is preselected: the bar asks for the next choice, like the buy button.
		const missing = await page.evaluate(() => window.SawernaProductSelection.getState().missingText);
		expect(missing).toMatch(/^Vali /);
		await expect(bar.locator('[data-sawerna-sticky-label]')).toHaveText(missing);
		await noOverflow(page);

		await button.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await expect(bar).toBeHidden();
		expect(errors).toEqual([]);
	});

	test('sticky bar on the corner product asks for the corner and focuses its row', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile', 'mobile only');
		const errors = watchErrors(page);
		// Legs from the URL: the corner is the only choice left.
		await open(page, CORNER + '?attribute_pa_jalad=jalg-2-pilt');
		const bar = page.locator('[data-sawerna-sticky-bar]');
		const button = page.locator('.sawerna-single-product__purchase .single_add_to_cart_button');
		const below = await button.evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY + 400);
		await page.evaluate((y) => window.scrollTo(0, y), below);
		await expect(bar).toBeVisible();
		await expect(bar.locator('[data-sawerna-sticky-label]')).toHaveText('Vali diivani nurk');

		await bar.locator('[data-sawerna-sticky-buy]').click();
		const corner = page.locator('[data-selector-row][data-attribute-key="pa_diivani-nurk"]');
		await expect(corner).toHaveClass(/is-open/);
		await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.closest('[data-selector-row]')
			? document.activeElement.closest('[data-selector-row]').getAttribute('data-attribute-key')
			: document.activeElement && document.activeElement.getAttribute('data-attribute-key'))).toBe('pa_diivani-nurk');
		expect(errors).toEqual([]);
	});

	test('contact dialog opens, carries the current choices and closes on Escape', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, OSEL);
		const state = await page.evaluate(() => window.SawernaProductSelection.getState());
		const trigger = page.locator('.sawerna-pp-contact__trigger');
		const dialog = page.locator('[data-sawerna-contact-dialog]');

		await trigger.click();
		await expect(dialog).toBeVisible();
		const href = await dialog.locator('[data-sawerna-contact-mail]').getAttribute('href');
		const body = decodeURIComponent(href.split('body=')[1] || '');
		for (const value of Object.values(state.selections)) {
			expect(body).toContain(value);
		}
		expect(body).toContain('Mõõdud: ' + state.selections.pa_moodud);
		await expect(dialog.locator('[data-sawerna-contact-choices]')).toContainText(state.selections.pa_moodud);
		await noOverflow(page);

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(trigger).toBeFocused();
		expect(errors).toEqual([]);
	});

	for (const [url, expected] of [[OSEL, true], [PILLOW, true], [CORNER, false]]) {
		test(`measurements block ${expected ? 'renders' : 'is absent'}: ${url}`, async ({ page }) => {
			const errors = watchErrors(page);
			await open(page, url);
			const block = page.locator('[data-sawerna-measurements]');
			if (expected) {
				await expect(block).toHaveCount(1);
				await expect(block.locator('[data-measure-key]:visible').first()).toBeVisible();
				// The same rows are not repeated in the "Lisainfo" table.
				const keys = await block.locator('[data-measure-key]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-measure-key')));
				for (const key of keys) {
					const cls = key.startsWith('dim_') ? 'dimensions' : 'attribute_' + key;
					await expect(page.locator(`.woocommerce-product-attributes-item--${cls}`)).toHaveCount(0);
				}
			} else {
				await expect(block).toHaveCount(0);
			}
			await noOverflow(page);
			expect(errors).toEqual([]);
		});
	}

	test('sale badge floors the percent and follows the variation', async ({ page }) => {
		const errors = watchErrors(page);
		// Only the first row is preselected on load: the full variation comes from the URL.
		await open(page, OSEL + '?attribute_pa_moodud=120-x-200-cm&attribute_pa_madratsi-jaikus=jaik-3&attribute_pa_kangas=beez');
		const badge = page.locator('.sawerna-single-product__price-main [data-sawerna-sale-badge]');
		await expect(badge).toBeVisible();

		const expectedFor = () => page.evaluate(() => {
			const form = document.querySelector('form.variations_form');
			const id = parseInt(form.querySelector('input.variation_id').value, 10);
			const v = JSON.parse(form.getAttribute('data-product_variations')).find((x) => x.variation_id === id);
			return '-' + Math.floor(((v.display_regular_price - v.display_price) / v.display_regular_price) * 100 + 1e-9) + '%';
		});
		await expect(badge).toHaveText(await expectedFor());

		// 180 x 200: 959 -> 769 is 19.8 %, rounding would say 20.
		await page.locator('select[name="attribute_pa_moodud"]').selectOption('180-x-200-cm');
		await page.waitForTimeout(500);
		const after = await expectedFor();
		expect(['-19%', '-14%']).toContain(after);
		await expect(badge).toHaveText(after);
		expect(errors).toEqual([]);
	});

	test('fabric help renders under the fabric choice', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, FABRIC);
		const help = page.locator('.sawerna-pp-fabric-help[data-fabric-card="1"]');
		await expect(help).toHaveCount(1);
		await expect(help).toBeVisible();
		await expect(page.locator('.sawerna-single-product__fabric-card')).toHaveCount(0);
		await help.locator('.sawerna-pp-fabric-help__button').click();
		await expect(page.locator('[data-sawerna-contact-dialog]')).toBeVisible();
		await page.keyboard.press('Escape');
		await noOverflow(page);
		expect(errors).toEqual([]);
	});

	test('description is open and the other sections collapse', async ({ page }) => {
		// With the new design the buy column keeps only rows that have content; Ösel has none locally
		// (no transport text, no reviews, no showrooms), the corner test product has "Salongid".
		await open(page, CORNER);
		await expect(page.locator('.sawerna-pp-details__description')).toBeVisible();
		const item = page.locator('details.sawerna-pp-details__item').first();
		await expect(item).not.toHaveAttribute('open', '');
		await item.locator('summary').click();
		await expect(item).toHaveAttribute('open', '');
		await expect(page.locator('[data-product-tabs]')).toHaveCount(0);
	});

	test('screenshots', async ({ page }, testInfo) => {
		test.skip(!SHOTS, 'set SHOTS_DIR');
		for (const [name, url] of [['osel', OSEL], ['corner', CORNER], ['aspen', ASPEN], ['catania-fabric', FABRIC]]) {
			await open(page, url);
			await settle(page);
			await noOverflow(page);
			await page.screenshot({ path: path.join(SHOTS, `${testInfo.project.name}-${name}.png`), fullPage: true });
		}
	});
});

// Showroom locations (meta _sawerna_showroom_locations): never set (missing or empty) = "E-poes" on read, the
// explicit array( 'none' ) = no location info, a variation without its own value inherits the parent.
// Data from ?sawerna_test=showroom_setup (removed again in afterAll). Desktop project only: shared data.
test.describe('showroom locations default', () => {
	let data = null;
	const BADGE = '[data-single-product-location-badge-text]';
	const classic = (context) => context.addCookies([{ name: 'sawerna_test_pp_features', value: encodeURIComponent(JSON.stringify({ design: false })), url: 'https://sawernau.local' }]);
	const variations = (page) => page.locator('form.variations_form').evaluate((form) => JSON.parse(form.getAttribute('data-product_variations')));

	test.beforeAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		const response = await request.get('/?sawerna_test=showroom_setup');
		expect(response.ok()).toBeTruthy();
		data = await response.json();
	});

	test.afterAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		await request.get('/?sawerna_test=showroom_cleanup');
	});

	test.beforeEach(async ({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
	});

	test('classic layout: no meta / empty meta show "E-poes", explicit none shows nothing', async ({ page, context }) => {
		const errors = watchErrors(page);
		await classic(context);
		for (const key of ['default', 'empty']) {
			await page.goto(data.urls[key], { waitUntil: 'load' });
			await expect(page.locator(`${BADGE}:visible`)).toHaveText(['Saadaval ainult E-poes']);
		}
		await page.goto(data.urls.none, { waitUntil: 'load' });
		await expect(page.locator(`${BADGE}:visible`)).toHaveCount(0);
		await page.goto(data.urls.salon, { waitUntil: 'load' });
		await expect(page.locator(`${BADGE}:visible`)).toHaveText(['Saadaval E-poes, Tallinna salongis']);

		// Variable: parent never set = "E-poes"; a variation inherits it, its own value wins, its own "none" hides it.
		await open(page, data.urls.variable);
		await expect(page.locator(`${BADGE}:visible`)).toHaveText(['Saadaval ainult E-poes']);
		const select = page.locator('select[name="attribute_valik"]');
		await select.selectOption('none');
		await expect(page.locator(`${BADGE}:visible`)).toHaveCount(0);
		await select.selectOption('tallinn');
		await expect(page.locator(`${BADGE}:visible`)).toHaveText(['Tule tutvu näidisega Tallinna salongis']);
		await select.selectOption('inherit');
		await expect(page.locator(`${BADGE}:visible`)).toHaveText(['Saadaval ainult E-poes']);
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('new design: variation payload, "Salongid" row and contact panel agree with the default', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, data.urls.variable);
		const payload = Object.fromEntries((await variations(page)).map((v) => [v.attributes.attribute_valik, v]));
		expect(payload.inherit.sawerna_location_badge_texts).toEqual(['Saadaval ainult E-poes']);
		expect(payload.tallinn.sawerna_location_badge_texts).toEqual(['Tule tutvu näidisega Tallinna salongis']);
		expect(payload.none.sawerna_location_badge_texts).toEqual([]); // Explicit none: no fallback to the parent.

		// "E-poes" is not a physical showroom: no "Salongid" row and no showroom list in the contact panel.
		for (const key of ['default', 'empty', 'none']) {
			await page.goto(data.urls[key], { waitUntil: 'load' });
			await expect(page.locator('[data-details-key="showrooms"]')).toHaveCount(0);
			await expect(page.locator('.sawerna-pp-contact__showrooms')).toHaveCount(0);
		}
		await page.goto(data.urls.salon, { waitUntil: 'load' });
		await expect(page.locator('[data-details-key="showrooms"] .sawerna-pp-summary-details__rooms li')).toHaveCount(1);
		await expect(page.locator('.sawerna-pp-contact__showrooms li')).toHaveCount(1);
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('admin: "E-poes" pre-ticked when never set, nothing ticked for explicit none, variations inherit', async ({ page, request }) => {
		const response = await request.get('/?sawerna_test=showroom_admin');
		expect(response.ok()).toBeTruthy();
		const html = await response.json();
		const ticked = async (markup) => {
			await page.setContent(markup);
			return page.locator('input[name="_sawerna_showroom_locations[]"]:checked').evaluateAll((list) => list.map((i) => i.value));
		};
		expect(await ticked(html.products.default)).toEqual(['online_only']);
		expect(await ticked(html.products.empty)).toEqual(['online_only']);
		expect(await ticked(html.products.none)).toEqual([]);
		expect(await ticked(html.products.salon)).toEqual(['online_only', 'tallinn_salon']);
		expect(await ticked(html.products.variable)).toEqual(['online_only']);
		await page.setContent(html.products.none);
		await expect(page.locator('input[name="_sawerna_showroom_locations_present"]')).toHaveCount(1);

		const selected = async (markup) => {
			await page.setContent(markup);
			const select = page.locator('select[name^="sawerna_showroom_location"]');
			return { value: await select.inputValue(), inherit: (await select.locator('option[value=""]').textContent()).trim() };
		};
		expect(await selected(html.variations.inherit)).toEqual({ value: '', inherit: 'Kasuta põhitoote seadet (E-poes)' });
		expect((await selected(html.variations.tallinn)).value).toBe('tallinn_salon');
		expect((await selected(html.variations.none)).value).toBe('none');
	});
});
