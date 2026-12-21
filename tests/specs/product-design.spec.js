// Product page design (client prototype): layout sanity, gallery, availability, fact sheet, data-driven sections.
// Run: cd tests && npx playwright test product-design
// Full-page screenshots: SHOTS_DIR=/abs/dir npx playwright test product-design -g screenshots
const { test, expect } = require('@playwright/test');
const path = require('path');
const { watchErrors, settle } = require('./helpers');

const SHOTS = process.env.SHOTS_DIR || '';
const CORNER = '/product/testi-diivan-variatsioonidega/';
const BORG = '/product/nurgadiivan-borg-3a/';
const OSEL = '/product/kontinentaalvoodi-osel/';
const TOMMY = '/product/pesukastiga-voodi-tommy-2/';
const PILLOW = '/product/padi-aloe-vera-50x60-cm/';
const CATANIA = '/product/diivan-catania-kangaga/';
const RISTO = '/product/kontinentaalvoodi-risto/';
const MIXED = '/product/vedruvoodi-linda-peatsiga/';
const ASPEN_OE = '/product/nurgadiivan-aspen-oe/';
const ALL = [CORNER, BORG, OSEL, TOMMY, PILLOW, CATANIA, RISTO];

async function open(page, url) {
	await page.goto(url, { waitUntil: 'load' });
	await page.waitForFunction(() => window.SawernaProductSelection && typeof window.SawernaProductSelection.getState === 'function');
	await page.waitForTimeout(500);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function setTestData(page, data) {
	await page.context().addCookies([{ name: 'sawerna_test_pp', value: encodeURIComponent(JSON.stringify(data)), url: 'https://sawernau.local' }]);
}

test.describe('product page design', () => {
	test('no horizontal overflow at 390/768/1280/1440 and no console errors', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'sets its own viewports');
		test.setTimeout(240_000);
		const errors = watchErrors(page);
		for (const url of ALL) {
			for (const width of [390, 768, 1280, 1440]) {
				await page.setViewportSize({ width, height: 900 });
				await open(page, url);
				expect(await overflow(page), `${url} @ ${width}`).toBeLessThanOrEqual(0);
			}
		}
		// Back-to-back navigations can abort a stylesheet request of the previous page (net::ERR_FAILED);
		// that is the test's own navigation, not a page error.
		expect(errors.filter((e) => !e.includes('net::ERR_FAILED'))).toEqual([]);
	});

	test('design markup is in place', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, OSEL);
		await expect(page.locator('body')).toHaveClass(/sawerna-pp-design/);
		await expect(page.locator('.sawerna-pp-title-row h1')).toBeVisible();
		await expect(page.locator('[data-sawerna-availability]')).toBeVisible();
		// Price block comes after the option rows, before the buy button.
		const order = await page.evaluate(() => {
			const pos = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect().top + window.scrollY : -1; };
			return [pos('[data-product-attribute-selectors]'), pos('.sawerna-single-product__price-grid'), pos('.sawerna-single-product__purchase')];
		});
		expect(order[0]).toBeLessThan(order[1]);
		expect(order[1]).toBeLessThan(order[2]);
		await expect(page.locator('[data-sawerna-story]')).toHaveCount(1);
		await expect(page.locator('[data-sawerna-facts]')).toBeVisible();
		expect(errors).toEqual([]);
	});

	test('gallery works by click, keyboard and swipe', async ({ page }, testInfo) => {
		const errors = watchErrors(page);
		await open(page, BORG);
		const active = () => page.locator('[data-gallery-thumb].is-active').getAttribute('data-image-id');
		const first = await active();

		if (testInfo.project.name === 'desktop') {
			await page.locator('[data-gallery-main-nav="next"]').click();
			await expect.poll(active).not.toBe(first);
			await page.locator('[data-gallery-main-nav="prev"]').click();
			await expect.poll(active).toBe(first);

			await page.locator('[data-gallery-thumb]').nth(2).click();
			const third = await page.locator('[data-gallery-thumb]').nth(2).getAttribute('data-image-id');
			await expect.poll(active).toBe(third);

			const main = page.locator('[data-gallery-main]');
			await main.focus();
			await page.keyboard.press('ArrowRight');
			await expect.poll(active).not.toBe(third);
			await page.keyboard.press('ArrowLeft');
			await expect.poll(active).toBe(third);
		} else {
			const main = page.locator('[data-gallery-main]');
			await main.scrollIntoViewIfNeeded();
			const box = await main.boundingBox();
			const swipe = async (fromX, toX) => {
				await main.evaluate((el, { fromX, toX, y }) => {
					const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
					el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(fromX)], changedTouches: [touch(fromX)] }));
					el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(toX)] }));
				}, { fromX, toX, y: box.y + box.height / 2 });
			};
			await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2);
			await expect.poll(active).not.toBe(first);
			await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8);
			await expect.poll(active).toBe(first);
			// A swipe does not open the lightbox.
			await expect(page.locator('[data-gallery-lightbox]')).toBeHidden();
		}
		expect(errors).toEqual([]);
	});

	test('availability line follows the chosen variation', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, MIXED);
		const line = page.locator('[data-sawerna-availability-text]');
		await expect(line).toBeVisible();

		const variations = await page.evaluate(() => JSON.parse(document.querySelector('form.variations_form').getAttribute('data-product_variations')));
		const statuses = new Set(variations.map((v) => v.sawerna_availability && v.sawerna_availability.status));
		expect(statuses.size).toBeGreaterThan(1);

		for (const variation of variations) {
			for (const [name, value] of Object.entries(variation.attributes)) {
				if (value) {
					await page.locator(`select[name="${name}"]`).selectOption(value);
				}
			}
			await expect(line).toHaveText(variation.sawerna_availability.text);
			await expect(page.locator('[data-sawerna-availability]')).toHaveClass(new RegExp('is-' + variation.sawerna_availability.status));
		}
		expect(errors).toEqual([]);
	});

	test('fact sheet shows the chosen corner, jump links move focus', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, CORNER);
		const corner = page.locator('[data-sawerna-facts] [data-fact-key="pa_diivani-nurk"] [data-fact-value]');
		await expect(corner).toHaveText('Valimata');
		// No measurement data on this product: the block is a plain fact sheet.
		await expect(page.locator('[data-sawerna-measurements]')).toHaveCount(0);

		const row = page.locator('[data-selector-row][data-attribute-key="pa_diivani-nurk"]');
		const option = row.locator('[data-selector-option]:not([disabled])').first();
		const label = await option.getAttribute('data-option-label');
		await option.click();
		await expect(corner).toHaveText(label);

		await page.locator('.sawerna-pp-short__more').click();
		await expect(page.locator('[data-sawerna-story]')).toBeInViewport();
		await page.locator('.sawerna-pp-story__back').click();
		await expect(page.locator('.sawerna-single-product__summary')).toBeFocused();
		expect(errors).toEqual([]);
	});

	test('sections without data stay hidden', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, OSEL);
		await expect(page.locator('[data-sawerna-color-products]')).toHaveCount(0);
		await expect(page.locator('[data-sawerna-gallery-note]')).toBeHidden();
		await expect(page.locator('.sawerna-pp-service a.sawerna-pp-service__row, .sawerna-pp-service div.sawerna-pp-service__row')).toHaveCount(0);
		await expect(page.locator('.sawerna-pp-short__text')).toHaveCount(0);

		await open(page, RISTO);
		await expect(page.locator('[data-sawerna-availability-text]')).toHaveText('Laost otsas');
		await expect(page.locator('.sawerna-pp-story__image')).toHaveCount(0);
		expect(errors).toEqual([]);
	});

	test('data hooks: colour products, gallery note and delivery row render when data exists', async ({ page }) => {
		const errors = watchErrors(page);
		await setTestData(page, { colors: [3393, 1174, 3046], note: 'Fotol on parem nurk eest vaadates.', delivery: 'Tarne välisukseni 0 €' });
		await open(page, CORNER);

		const colors = page.locator('[data-sawerna-color-products]');
		await expect(colors).toBeVisible();
		await expect(colors.locator('[data-sawerna-color-link]')).toHaveCount(3);
		await expect(colors.locator('[aria-current="page"]')).toHaveCount(1);
		await expect(page.locator('[data-sawerna-gallery-note]')).toHaveText('Fotol on parem nurk eest vaadates.');
		await expect(page.locator('.sawerna-pp-service')).toContainText('Tarne välisukseni 0 €');

		// A chosen corner travels with the colour link.
		const row = page.locator('[data-selector-row][data-attribute-key="pa_diivani-nurk"]');
		await row.locator('[data-selector-option]:not([disabled])').first().click();
		const link = colors.locator('[data-sawerna-color-link]:not([aria-current])').first();
		await link.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault(), { once: true }));
		await link.click();
		await expect(link).toHaveAttribute('href', /attribute_pa_diivani-nurk=/);
		expect(await overflow(page)).toBeLessThanOrEqual(0);
		expect(errors).toEqual([]);
		await page.context().clearCookies();
	});

	test('Aspen OE: the chosen variation image leads the gallery at large size, reset restores', async ({ page }) => {
		const errors = watchErrors(page);
		await open(page, ASPEN_OE);
		const firstThumb = page.locator('[data-gallery-thumb]').first();
		const mainImg = page.locator('[data-gallery-main] img');
		const parentId = await firstThumb.getAttribute('data-image-id');
		const frame = await page.locator('[data-gallery-main]').boundingBox();

		const variations = await page.evaluate(() => JSON.parse(document.querySelector('form.variations_form').getAttribute('data-product_variations')));
		const imageFor = (kangas, side) => variations.find((v) => v.attributes.attribute_pa_kangas === kangas && v.attributes.attribute_pa_nurgapoolsus === side);

		const expectVariation = async (variation) => {
			expect(variation.sawerna_gallery[0].id).toBe(variation.image_id);
			await expect(firstThumb).toHaveAttribute('data-image-id', String(variation.image_id));
			await expect(firstThumb).toHaveClass(/is-active/);
			await expect.poll(() => mainImg.evaluate((img) => img.currentSrc)).toContain(variation.sawerna_gallery[0].full_src.split('/').pop().replace(/\.\w+$/, ''));
			const src = await mainImg.evaluate((img) => img.currentSrc);
			expect(src).not.toMatch(/-600x600\./);
			expect(await mainImg.getAttribute('srcset')).toBeTruthy();
		};

		const kangas = await page.locator('select[name="attribute_pa_kangas"]').inputValue();
		await page.locator('select[name="attribute_pa_nurgapoolsus"]').selectOption('parempoolne');
		await expectVariation(imageFor(kangas, 'parempoolne'));

		const other = variations.map((v) => v.attributes.attribute_pa_kangas).find((k) => k !== kangas);
		await page.locator('select[name="attribute_pa_kangas"]').selectOption(other);
		await expectVariation(imageFor(other, 'parempoolne'));
		// Same frame size: no layout shift when the image changes.
		const after = await page.locator('[data-gallery-main]').boundingBox();
		expect(Math.round(after.height)).toBe(Math.round(frame.height));

		await page.locator('select[name="attribute_pa_nurgapoolsus"]').selectOption('');
		await expect(firstThumb).toHaveAttribute('data-image-id', parentId);
		expect(errors).toEqual([]);
	});

	test('Aspen OE: a variation gallery rebuilds the thumbnails, reset restores them', async ({ page }) => {
		const errors = watchErrors(page);
		await setTestData(page, { vgallery: [180, 179] });
		await open(page, ASPEN_OE);
		const ids = () => page.locator('[data-gallery-thumb]').evaluateAll((els) => els.map((el) => el.getAttribute('data-image-id')));
		const before = await ids();

		await page.locator('select[name="attribute_pa_nurgapoolsus"]').selectOption('vasakpoolne');
		const variationId = await page.evaluate(() => parseInt(document.querySelector('input.variation_id').value, 10));
		const variation = await page.evaluate((id) => JSON.parse(document.querySelector('form.variations_form').getAttribute('data-product_variations')).find((v) => v.variation_id === id), variationId);
		await expect.poll(ids).toEqual([String(variation.image_id), '180', '179']);

		// Arrows / swipe walk the rebuilt set.
		const active = () => page.locator('[data-gallery-thumb].is-active').getAttribute('data-image-id');
		const main = page.locator('[data-gallery-main]');
		await main.focus();
		await page.keyboard.press('ArrowRight');
		await expect.poll(active).toBe('180');
		await page.locator('[data-gallery-thumb]').nth(2).click();
		await expect.poll(active).toBe('179');

		await page.locator('select[name="attribute_pa_nurgapoolsus"]').selectOption('');
		await expect.poll(ids).toEqual(before);
		expect(errors).toEqual([]);
		await page.context().clearCookies();
	});

	test('screenshots', async ({ page }, testInfo) => {
		test.skip(!SHOTS, 'set SHOTS_DIR');
		for (const [name, url] of [['corner', CORNER], ['osel', OSEL], ['tommy', TOMMY], ['catania', CATANIA]]) {
			await open(page, url);
			await settle(page);
			await page.screenshot({ path: path.join(SHOTS, `ours-${name}-${testInfo.project.name}.png`), fullPage: true });
		}
	});
});
