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
		// Only the first row starts open.
		if (!(await row.getAttribute('class')).includes('is-open')) {
			await row.locator('[data-selector-toggle]').click();
		}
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
		if (!(await row.getAttribute('class')).includes('is-open')) {
			await row.locator('[data-selector-toggle]').click();
		}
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

// "Dekoratiivpadi Kera" bug: fabric tiles must not show the parent's photo under other colours.
// Data from the fixture endpoint ?sawerna_test=kera_setup (removed again in afterAll):
// A, B own photos; C no photo + fabric sample; D no photo, no sample; E variation image = parent's main image (178).
test.describe('colour tiles without own variation photos (Kera)', () => {
	let kera = null;
	const PARENT_FILE = 'Aspen-OE-XL'; // Attachment 178, the parent's main image.

	test.beforeAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		const response = await request.get('/?sawerna_test=kera_setup');
		expect(response.ok()).toBeTruthy();
		kera = await response.json();
	});

	test.afterAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		await request.get('/?sawerna_test=kera_cleanup');
	});

	test('photo only for own variation photos, else fabric sample, else a neutral box of the same size', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
		const errors = watchErrors(page);
		await open(page, kera.url);
		const row = page.locator('[data-selector-row][data-attribute-key="pa_kangas"]');
		if (!(await row.getAttribute('class')).includes('is-open')) {
			await row.locator('[data-selector-toggle]').click();
		}
		const tile = (key) => row.locator(`[data-selector-option][data-option-value="sawerna-test-kera-${key}"]`);

		for (const key of ['a', 'b']) {
			await expect(tile(key)).toHaveClass(/has-photo/);
			await expect(tile(key).locator('img.sawerna-pp-option-photo')).toHaveCount(1);
		}
		// C: its fabric sample, no product photo.
		await expect(tile('c')).not.toHaveClass(/has-photo/);
		await expect(tile('c').locator('img.sawerna-pp-option-photo')).toHaveCount(0);
		await expect(tile('c').locator('.sawerna-single-product__selector-option-media img')).toHaveCount(1);
		// D (no photo, no sample) and E (only the parent's main image): neutral box, no image at all.
		for (const key of ['d', 'e']) {
			await expect(tile(key)).not.toHaveClass(/has-photo/);
			await expect(tile(key).locator('img')).toHaveCount(0);
			await expect(tile(key).locator('.sawerna-single-product__selector-option-media')).toBeVisible();
		}
		// The parent's photo never appears in a tile.
		const sources = await row.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src') || ''));
		expect(sources.filter((src) => src.includes(PARENT_FILE))).toEqual([]);

		// Same media box and tile size for all three tile types.
		const boxes = await row.locator('[data-selector-option] .sawerna-single-product__selector-option-media').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
		expect(new Set(boxes).size).toBe(1);
		expect(boxes[0]).toBeGreaterThan(40);
		const tiles = await row.locator('[data-selector-option]').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
		expect(Math.max(...tiles) - Math.min(...tiles)).toBeLessThanOrEqual(2);
		if (SHOTS) {
			await page.locator('.sawerna-single-product__summary').screenshot({ path: path.join(SHOTS, 'kera-tiles-desktop.png') });
		}
		// No quantity stepper in the new design, also after WooCommerce shows it for the found variation.
		await expect(page.locator('.sawerna-single-product__purchase .quantity')).toBeHidden();
		expect(errors).toEqual([]);
	});
});

// Client's Kera on stage: some fabrics have an own variation photo, the others only a fabric sample image or only a
// hex colour. Data from ?sawerna_test=kera_mix_setup (removed again in afterAll), see the fixture for the terms.
test.describe('mixed fabric tiles: own photo, sample image, hex colour, nothing (Kera mix)', () => {
	let mix = null;
	const PARENT_FILE = 'Aspen-OE-XL'; // Attachment 178, the parent's main image.

	test.beforeAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		const response = await request.get('/?sawerna_test=kera_mix_setup');
		expect(response.ok()).toBeTruthy();
		mix = await response.json();
	});

	test.afterAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		await request.get('/?sawerna_test=kera_mix_cleanup');
	});

	test('own photo, else the fabric sample image or colour, else a neutral box, all the same size', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
		test.setTimeout(150_000);
		const errors = watchErrors(page);
		for (const width of [1440, 390]) {
			await page.setViewportSize({ width, height: 900 });
			await open(page, mix.url);
			const row = page.locator('[data-selector-row][data-attribute-key="pa_kangas"]');
			if (!(await row.getAttribute('class')).includes('is-open')) {
				await row.locator('[data-selector-toggle]').click();
			}
			const tile = (key) => row.locator(`[data-selector-option][data-option-value="sawerna-test-keramix-${key}"]`);
			const media = (key) => tile(key).locator('.sawerna-single-product__selector-option-media');
			const shown = (key) => media(key).evaluate((el) => Array.from(el.children)
				.filter((child) => getComputedStyle(child).display !== 'none')
				.map((child) => ({ tag: child.tagName, cls: child.className, bg: getComputedStyle(child).backgroundColor, src: child.getAttribute('src') || '' })));

			// A, B: the own variation photo (A's term colour does not replace it).
			for (const key of ['a', 'b']) {
				await expect(tile(key)).toHaveClass(/has-photo/);
				const items = await shown(key);
				expect(items).toHaveLength(1);
				expect(items[0].cls).toContain('sawerna-pp-option-photo');
			}
			// C, H: the fabric sample image (H also has a colour: the image swatch type puts the image first).
			for (const key of ['c', 'h']) {
				await expect(tile(key)).not.toHaveClass(/has-photo/);
				const items = await shown(key);
				expect(items).toHaveLength(1);
				expect(items[0].tag).toBe('IMG');
				expect(items[0].cls).not.toContain('sawerna-pp-option-photo');
			}
			// F, G (only a colour, G stored without "#"), E (only the parent's photo + a colour): a colour tile.
			for (const [key, rgb] of [['f', 'rgb(122, 92, 62)'], ['g', 'rgb(47, 107, 79)'], ['e', 'rgb(201, 183, 156)']]) {
				await expect(tile(key)).not.toHaveClass(/has-photo/);
				await expect(tile(key).locator('img')).toHaveCount(0);
				const items = await shown(key);
				expect(items).toHaveLength(1);
				expect(items[0].cls).toContain('sawerna-single-product__selector-option-color');
				expect(items[0].bg).toBe(rgb);
			}
			// D (nothing): a neutral box, no image, no colour.
			expect(await shown('d')).toEqual([]);
			await expect(media('d')).toBeVisible();
			// The parent's photo never appears in a tile, and no photo repeats.
			const sources = await row.locator('[data-selector-option] img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src') || ''));
			expect(sources.filter((src) => src.includes(PARENT_FILE))).toEqual([]);
			expect(new Set(sources).size).toBe(sources.length);

			// One media box size and one tile height for every kind; the colour fills its box.
			const boxes = await row.locator('[data-selector-option] .sawerna-single-product__selector-option-media').evaluateAll((els) => els.map((el) => [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)].join('x')));
			expect(new Set(boxes).size, boxes.join(' ')).toBe(1);
			const fill = await media('f').evaluate((el) => {
				const box = el.getBoundingClientRect();
				const swatch = el.querySelector('.sawerna-single-product__selector-option-color').getBoundingClientRect();
				return [Math.round(swatch.width - box.width), Math.round(swatch.height - box.height)];
			});
			expect(fill).toEqual([0, 0]);
			const tiles = await row.locator('[data-selector-option]').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
			expect(Math.max(...tiles) - Math.min(...tiles)).toBeLessThanOrEqual(2);
			expect(await overflow(page)).toBeLessThanOrEqual(0);
			if (SHOTS) {
				await row.screenshot({ path: path.join(SHOTS, `kera-mix-tiles-${width}.png`) });
			}

			// Choosing the colour-only fabric shows its colour on the closed row.
			await tile('f').click();
			// The preview is re-rendered after each change: read it in one step.
			await expect.poll(() => row.evaluate((el) => {
				const swatch = el.querySelector('[data-selector-preview] .sawerna-single-product__selector-preview-color');
				return swatch ? getComputedStyle(swatch).backgroundColor : '';
			})).toBe('rgb(122, 92, 62)');
		}
		expect(errors).toEqual([]);
	});

	test('the lightbox follows a variation gallery', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
		const errors = watchErrors(page);
		await open(page, mix.url);
		const row = page.locator('[data-selector-row][data-attribute-key="pa_kangas"]');
		if (!(await row.getAttribute('class')).includes('is-open')) {
			await row.locator('[data-selector-toggle]').click();
		}
		await row.locator('[data-selector-option][data-option-value="sawerna-test-keramix-b"]').click();
		const variation = await page.evaluate(() => {
			const form = document.querySelector('form.variations_form');
			const id = parseInt(form.querySelector('input.variation_id').value, 10);
			return JSON.parse(form.getAttribute('data-product_variations')).find((v) => v.variation_id === id);
		});
		expect(variation.sawerna_gallery.length).toBeGreaterThan(1);
		await expect(page.locator('[data-gallery-thumb]').first()).toHaveAttribute('data-image-id', String(variation.sawerna_gallery[0].id));

		await page.locator('[data-gallery-main]').click();
		const lightbox = page.locator('[data-gallery-lightbox]');
		await expect(lightbox).toBeVisible();
		const image = lightbox.locator('[data-gallery-lightbox-image]');
		const file = (src) => src.split('/').pop().replace(/\.\w+$/, '');
		await expect.poll(() => image.getAttribute('src')).toContain(file(variation.sawerna_gallery[0].full_src));
		await expect(lightbox.locator('[data-gallery-lightbox-thumb]')).toHaveCount(variation.sawerna_gallery.length);
		await lightbox.locator('[data-gallery-nav="next"]').click();
		await expect.poll(() => image.getAttribute('src')).toContain(file(variation.sawerna_gallery[1].full_src));
		await page.keyboard.press('Escape');
		await expect(lightbox).toBeHidden();
		expect(errors).toEqual([]);
	});
});

// Gallery lightbox: a direct child of <body> above everything (the sticky header, the option tiles), image centred.
test.describe('gallery lightbox', () => {
	// Opens the lightbox and returns geometry for the checks below.
	async function measure(page) {
		return page.evaluate(() => {
			const lightbox = document.querySelector('[data-gallery-lightbox]');
			const image = lightbox.querySelector('[data-gallery-lightbox-image]');
			const thumbs = lightbox.querySelector('.sawerna-single-product__lightbox-thumbs');
			const r = image.getBoundingClientRect();
			const inLightbox = (x, y) => {
				const el = document.elementFromPoint(x, y);
				return Boolean(el && el.closest('[data-gallery-lightbox]'));
			};
			const stage = lightbox.querySelector('.sawerna-single-product__lightbox-image-wrap').getBoundingClientRect();
			const thumbsTop = thumbs && thumbs.getClientRects().length ? thumbs.getBoundingClientRect().top : window.innerHeight;
			// The sticky header sits in the top 60 px of the viewport after scrolling.
			const vw = window.innerWidth;
			return {
				vw,
				vh: window.innerHeight,
				parent: lightbox.parentElement.tagName,
				image: { x: r.x, y: r.y, w: r.width, h: r.height },
				stage: { top: stage.top, bottom: stage.bottom, cy: stage.top + stage.height / 2 },
				stageBottom: thumbsTop,
				headerCovered: [[10, 10], [vw / 2, 10], [vw / 2, 50], [vw - 90, 30], [10, 50]].every(([x, y]) => inLightbox(x, y)),
				center: (() => {
					const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
					return el === image;
				})(),
				scrollLocked: getComputedStyle(document.documentElement).overflow === 'hidden' && getComputedStyle(document.body).overflow === 'hidden',
				buttons: ['[data-gallery-close]', '[data-gallery-nav="prev"]', '[data-gallery-nav="next"]'].map((sel) => {
					const b = lightbox.querySelector(sel).getBoundingClientRect();
					return b.width > 0 && b.left >= 0 && b.right <= window.innerWidth && b.top >= 0 && b.bottom <= window.innerHeight && inLightbox(b.left + b.width / 2, b.top + b.height / 2);
				}),
				thumbsInside: !thumbs || thumbs.getBoundingClientRect().bottom <= window.innerHeight,
			};
		});
	}

	test('covers the sticky header and the option tiles, centred, at 1440/768/390', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'sets its own viewports');
		test.setTimeout(150_000);
		const errors = watchErrors(page);
		for (const width of [1440, 768, 390]) {
			await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			await open(page, BORG);
			// Option tiles of the open first row are on screen next to (or under) the gallery.
			const tile = page.locator('[data-selector-row].is-open [data-selector-option]').first();
			await page.evaluate(() => window.scrollTo(0, 250));
			await page.waitForTimeout(200);
			const tileBox = await tile.boundingBox();

			await page.locator('[data-gallery-main]').click({ position: { x: 40, y: 40 } });
			const lightbox = page.locator('[data-gallery-lightbox]');
			await expect(lightbox).toBeVisible();
			await page.waitForTimeout(200);
			const m = await measure(page);
			expect(m.parent, `${width}`).toBe('BODY');
			expect(m.headerCovered, `header covered @ ${width}`).toBe(true);
			expect(m.center, `image on top @ ${width}`).toBe(true);
			if (tileBox && tileBox.y > 0 && tileBox.y < m.vh) {
				const onTile = await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y).closest('[data-gallery-lightbox]')), { x: tileBox.x + tileBox.width / 2, y: tileBox.y + tileBox.height / 2 });
				expect(onTile, `no option tile above the lightbox @ ${width}`).toBe(true);
			}
			// Centred horizontally in the viewport and vertically in the space above the thumbnails, fits 90vw x 90vh.
			expect(Math.abs(m.image.x + m.image.w / 2 - m.vw / 2), `h-centre @ ${width}`).toBeLessThanOrEqual(2);
			expect(Math.abs(m.image.y + m.image.h / 2 - m.stage.cy), `v-centre @ ${width}`).toBeLessThanOrEqual(2);
			expect(m.stage.top).toBeGreaterThanOrEqual(0);
			expect(m.stage.bottom).toBeLessThanOrEqual(m.stageBottom);
			expect(m.image.w).toBeLessThanOrEqual(m.vw * 0.9 + 1);
			expect(m.image.h).toBeLessThanOrEqual(m.vh * 0.9 + 1);
			expect(m.image.y).toBeGreaterThanOrEqual(0);
			expect(m.image.y + m.image.h).toBeLessThanOrEqual(m.stageBottom);
			expect(m.buttons, `close/prev/next visible @ ${width}`).toEqual([true, true, true]);
			expect(m.thumbsInside).toBe(true);
			expect(m.scrollLocked).toBe(true);
			const scrollY = await page.evaluate(() => window.scrollY);
			await page.mouse.wheel(0, 800);
			await page.waitForTimeout(200);
			expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
			if (SHOTS && width !== 768) {
				await page.screenshot({ path: path.join(SHOTS, `lightbox-${width}.png`) });
			}

			// Arrows walk the images.
			const image = lightbox.locator('[data-gallery-lightbox-image]');
			const before = await image.getAttribute('src');
			await lightbox.locator('[data-gallery-nav="next"]').click();
			await expect.poll(() => image.getAttribute('src')).not.toBe(before);
			await page.keyboard.press('Escape');
			await expect(lightbox).toBeHidden();
			expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
		}
		expect(errors).toEqual([]);
	});

	test('keyboard: Enter opens, focus stays inside, Escape closes and focus returns', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'keyboard');
		const errors = watchErrors(page);
		await open(page, BORG);
		const main = page.locator('[data-gallery-main]');
		const lightbox = page.locator('[data-gallery-lightbox]');
		await main.focus();
		await page.keyboard.press('Enter');
		await expect(lightbox).toBeVisible();
		await expect(lightbox).toHaveAttribute('role', 'dialog');
		await expect(lightbox).toHaveAttribute('aria-modal', 'true');
		await expect(lightbox.locator('[data-gallery-close]')).toBeFocused();
		for (let i = 0; i < 14; i++) {
			await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab');
			expect(await page.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('[data-gallery-lightbox]')))).toBe(true);
		}
		await page.keyboard.press('Escape');
		await expect(lightbox).toBeHidden();
		await expect(main).toBeFocused();

		// The zoom button opens it too and gets the focus back.
		const zoom = page.locator('[data-sawerna-zoom]');
		if (await zoom.count()) {
			await zoom.click();
			await expect(lightbox).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(lightbox).toBeHidden();
			await expect(zoom).toBeFocused();
		}
		expect(errors).toEqual([]);
	});

	test('swipe walks the images on a touch screen', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile', 'touch');
		const errors = watchErrors(page);
		await open(page, BORG);
		await page.locator('[data-gallery-main]').tap({ position: { x: 40, y: 40 } });
		const lightbox = page.locator('[data-gallery-lightbox]');
		await expect(lightbox).toBeVisible();
		const active = () => lightbox.locator('[data-gallery-lightbox-thumb].is-active').getAttribute('data-lightbox-index');
		await expect.poll(active).toBe('0');
		const stage = lightbox.locator('.sawerna-single-product__lightbox-image-wrap');
		const box = await stage.boundingBox();
		const swipe = (fromX, toX) => stage.evaluate((el, { fromX, toX, y }) => {
			const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
			el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(fromX)], changedTouches: [touch(fromX)] }));
			el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(toX)] }));
		}, { fromX, toX, y: box.y + box.height / 2 });
		await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2);
		await expect.poll(active).toBe('1');
		await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8);
		await expect.poll(active).toBe('0');
		await lightbox.locator('[data-gallery-close]').tap();
		await expect(lightbox).toBeHidden();
		expect(errors).toEqual([]);
	});
});
