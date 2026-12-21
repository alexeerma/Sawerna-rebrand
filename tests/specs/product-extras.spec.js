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
		await expect(bar.locator('[data-sawerna-sticky-label]')).toHaveText('Lisa ostukorvi');
		await noOverflow(page);

		await button.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await expect(bar).toBeHidden();
		expect(errors).toEqual([]);
	});

	test('sticky bar on the corner product asks for the corner and focuses its row', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile', 'mobile only');
		const errors = watchErrors(page);
		await open(page, CORNER);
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
		await open(page, OSEL);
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
