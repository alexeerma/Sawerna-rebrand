// Product archive: new product card ("Lehe valikud → Pood"), colour thumbnails, and the existing
// shop filters / pagination / interior toggle with the new cards. Runs at 1440, 1280, 768 and 390.
// Data: Aspen OE (ID 5475): sw_card_name "Aspen OE", sw_card_extra "305 × 220 cm", 5 Vogue fabrics × 2 corners,
// each variation with its own photo, category Nurgadiivanid.
const { test, expect } = require('@playwright/test');
const { watchErrors } = require('./helpers');

const CORNER = '/product-category/diivanid/diivanid-diivanid/nurgadiivanid/';
const SOFAS = '/product-category/diivanid/';
const ASPEN = '[data-card-b][data-product-id="5475"]';

const WIDTHS = [
	{ width: 1440, height: 900, mobile: false },
	{ width: 1280, height: 860, mobile: false },
	{ width: 768, height: 1024, mobile: true },
	{ width: 390, height: 844, mobile: true },
];

async function noHorizontalOverflow(page) {
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow, 'horizontal overflow (px)').toBeLessThanOrEqual(0);
}

// Wait for the shop AJAX response and the grid swap.
async function shopUpdate(page, action) {
	const response = page.waitForResponse((r) => r.url().includes('admin-ajax.php') && (r.request().postData() || '').includes('sawerna_shop_filter_products'));
	await action();
	const json = await (await response).json();
	expect(json.success).toBeTruthy();
	await expect(page.locator('[data-shop-root="1"]')).not.toHaveClass(/is-loading/);
	return json;
}

for (const vp of WIDTHS) {
	test.describe(`archive @${vp.width}`, () => {
		test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width <= 400, hasTouch: vp.width <= 400 });

		// The viewport list above covers both form factors: run once (desktop project).
		test.beforeEach(async ({}, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'widths are set per describe');
		});

		test('card lines, price, availability, wishlist, srcset, no overflow / errors', async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto(CORNER, { waitUntil: 'load' });

			const card = page.locator(ASPEN);
			await expect(card).toHaveCount(1);
			await expect(card.locator('.sawerna-card__title')).toHaveText('Aspen OE'); // sw_card_name.
			await expect(card.locator('.sawerna-card__group')).toHaveText('Nurgadiivanid');
			await expect(card.locator('.sawerna-card__extra')).toHaveText('305 × 220 cm'); // sw_card_extra.
			await expect(card.locator('.sawerna-card__price')).toContainText('€');
			await expect(card.locator('.sawerna-card__availability')).toContainText(/Tellimisel|Laos|Laost otsas|variant/);
			await expect(card.locator('.sawerna-wishlist-button')).toHaveCount(1);

			// A card without sw_card_name shows the full product name; its empty extra line keeps one line of height.
			const plain = page.locator('[data-card-b]').filter({ hasText: 'Nurgadiivan "Aspen"' }).first();
			await expect(plain.locator('.sawerna-card__title')).toHaveText('Nurgadiivan "Aspen"');
			await expect(plain.locator('.sawerna-card__extra')).toHaveText('');
			expect((await plain.locator('.sawerna-card__extra').boundingBox()).height).toBeGreaterThanOrEqual(17);

			// Prices line up across a grid row (subgrid), even with two-line names and empty lines.
			const rowTops = await page.evaluate((sel) => {
				const li = document.querySelector(sel).closest('li');
				const top = Math.round(li.getBoundingClientRect().top);
				return [...li.parentElement.children]
					.filter((el) => Math.abs(Math.round(el.getBoundingClientRect().top) - top) < 3)
					.map((el) => Math.round(el.querySelector('.sawerna-card__price').getBoundingClientRect().top));
			}, ASPEN);
			expect(rowTops.length).toBeGreaterThan(1);
			expect(Math.max(...rowTops) - Math.min(...rowTops)).toBeLessThanOrEqual(1);

			// Every card image is responsive.
			const images = page.locator('[data-card-b] img.sawerna-card__img, [data-card-b] img.sawerna-card__choice-img');
			expect(await images.count()).toBeGreaterThan(10);
			const missing = await images.evaluateAll((imgs) => imgs.filter((i) => !i.getAttribute('srcset') || !i.getAttribute('sizes') || !i.hasAttribute('alt')).map((i) => i.src));
			expect(missing, 'images without srcset/sizes').toEqual([]);
			const lazy = await page.locator('[data-card-b] img.sawerna-card__choice-img').evaluateAll((imgs) => imgs.every((i) => i.getAttribute('loading') === 'lazy'));
			expect(lazy).toBeTruthy();

			await noHorizontalOverflow(page);
			await page.waitForTimeout(300);
			expect(errors, errors.join('\n')).toEqual([]);
		});

		test('Aspen OE: 3 colour photos + "+2"; a click swaps photo and link without navigating; link opens that fabric', async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto(CORNER, { waitUntil: 'load' });
			const card = page.locator(ASPEN);
			await card.scrollIntoViewIfNeeded();

			const choices = card.locator('button[data-card-choice]');
			await expect(choices).toHaveCount(3);
			await expect(card.locator('.sawerna-card__choice--more')).toHaveText('+2');
			await expect(card.locator('.sawerna-card__choice--more')).toHaveAttribute('aria-label', /Aspen OE · Vaata kõiki 5 valikut/);
			await expect(choices.nth(1)).toHaveAttribute('aria-label', 'Aspen OE · Vogue 05');

			const image = card.locator('img.sawerna-card__img');
			const link = card.locator('a.sawerna-card__link');
			const before = await image.getAttribute('src');
			const url = page.url();

			const data = JSON.parse(await choices.nth(1).getAttribute('data-card-choice'));
			await choices.nth(1).click();
			await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true');
			await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'false');
			await expect(image).not.toHaveAttribute('src', before);
			await expect(image).toHaveAttribute('src', data.src);
			await expect(image).toHaveAttribute('srcset', /\d+w/);
			await expect(link).toHaveAttribute('href', /[?&]attribute_pa_kangas=vogue05/);
			expect(page.url(), 'the colour button must not follow the card link').toBe(url);

			// The new photo actually loads.
			await expect.poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0)).toBeTruthy();

			// The card link now opens the product page with Vogue 05 selected.
			await link.click();
			await page.waitForURL(/\/product\/nurgadiivan-aspen-oe\/\?attribute_pa_kangas=vogue05/);
			await expect(page.locator('select[name="attribute_pa_kangas"]')).toHaveValue('vogue05');
			expect(errors, errors.join('\n')).toEqual([]);
		});

		test('colour thumbnails work with the keyboard', async ({ page }) => {
			await page.goto(CORNER, { waitUntil: 'load' });
			const card = page.locator(ASPEN);
			await card.scrollIntoViewIfNeeded();
			const choices = card.locator('button[data-card-choice]');
			const link = card.locator('a.sawerna-card__link');

			await link.focus();
			await page.keyboard.press('Tab');
			await expect(choices.nth(0)).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true');
			await expect(link).toHaveAttribute('href', /attribute_pa_kangas=vogue02/);

			await page.keyboard.press('Tab');
			await page.keyboard.press('Tab');
			await expect(choices.nth(2)).toBeFocused();
			await page.keyboard.press('Space');
			await expect(choices.nth(2)).toHaveAttribute('aria-pressed', 'true');
			await expect(link).toHaveAttribute('href', /attribute_pa_kangas=vogue11/);

			// Visible focus ring.
			const outline = await choices.nth(2).evaluate((el) => getComputedStyle(el).outlineStyle);
			expect(outline).not.toBe('none');
			expect(page.url()).toContain(CORNER);
		});

		test('filters, pagination and the interior toggle still work with the new cards', async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto(SOFAS, { waitUntil: 'load' });
			await expect(page.locator('ul.products.sawerna-card-grid [data-card-b]').first()).toBeVisible();

			// Pagination (AJAX), cards re-rendered in the new design.
			const next = page.locator('.sawerna-shop-pagination a[data-page="2"]').first();
			await next.scrollIntoViewIfNeeded();
			await shopUpdate(page, () => next.click());
			await expect(page).toHaveURL(/[?&](leht|paged)=2/);
			await expect(page.locator('.sawerna-shop-pagination .current')).toHaveText('2');
			await expect(page.locator('ul.products.sawerna-card-grid [data-card-b]').first()).toBeVisible();
			const page2Ids = await page.locator('[data-card-b]').evaluateAll((cards) => cards.map((c) => c.dataset.productId));

			// Interior toggle keeps the page and the product set.
			if (!vp.mobile) {
				await shopUpdate(page, () => page.locator('label[for="sawerna-desktop-interior-toggle"]').click());
			} else {
				await page.locator('[data-shop-mobile-open]').click();
				await page.locator('label[for="sawerna-mobile-interior-toggle"]').click();
				await shopUpdate(page, () => page.locator('[data-mobile-apply]').click());
			}
			await expect(page).toHaveURL(/[?&](sisepildid|interior_images)=1/);
			await expect(page).toHaveURL(/[?&](leht|paged)=2/);
			expect(await page.locator('[data-card-b]').evaluateAll((cards) => cards.map((c) => c.dataset.productId))).toEqual(page2Ids);

			// A filter (first checkbox option) resets to page 1 and returns new cards.
			if (!vp.mobile) {
				const group = page.locator('.sawerna-filter__group:has(input[type="checkbox"][data-filter-key])').first();
				const label = group.locator('label:has(input[data-filter-key])').first();
				if (!(await label.isVisible())) await group.locator('button').first().click();
				await shopUpdate(page, () => label.click());
			} else {
				await page.locator('[data-shop-mobile-open]').click();
				const group = page.locator('.sawerna-filter__group:has(input[type="checkbox"][data-filter-key])').first();
				const label = group.locator('label:has(input[data-filter-key])').first();
				if (!(await label.isVisible())) await group.locator('button').first().click();
				await label.click();
				await shopUpdate(page, () => page.locator('[data-mobile-apply]').click());
			}
			await expect(page).toHaveURL(/[?&]f_[a-z0-9_-]+=/);
			await expect(page).not.toHaveURL(/[?&](leht|paged)=2/);
			await expect(page.locator('[data-card-b]').first()).toBeVisible();

			// Colour buttons on AJAX-rendered cards still work (delegated handler).
			const choice = page.locator('[data-card-b] button[data-card-choice]').first();
			if (await choice.count()) {
				const card = choice.locator('xpath=ancestor::article[1]');
				await choice.scrollIntoViewIfNeeded();
				await choice.click();
				await expect(choice).toHaveAttribute('aria-pressed', 'true');
				await expect(card.locator('a.sawerna-card__link')).toHaveAttribute('href', /attribute_/);
			}

			await noHorizontalOverflow(page);
			expect(errors, errors.join('\n')).toEqual([]);
		});
	});
}

test.describe('shop page and big categories', () => {
	for (const path of ['/shop/', SOFAS, '/product-category/voodid/']) {
		test(`${path}: new cards render, no overflow, no errors`, async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto(path, { waitUntil: 'load' });
			const cards = page.locator('[data-card-b]');
			expect(await cards.count()).toBeGreaterThan(5);
			// Every card has a name, a price row and the heart; an empty extra line is still in the DOM.
			const broken = await cards.evaluateAll((list) => list.filter((c) => !c.querySelector('.sawerna-card__title a')?.textContent.trim() || !c.querySelector('.sawerna-card__extra') || !c.querySelector('.sawerna-wishlist-button')).length);
			expect(broken).toBe(0);
			// Colour rows follow the 1 / 2-3 / 4+ rule: photo buttons only (no fabric-sample dots), "+N" only next to a photo.
			const rows = await page.locator('.sawerna-card__choices').evaluateAll((list) => list.map((r) => ({ buttons: r.querySelectorAll('button[data-card-choice]').length, samples: r.querySelectorAll('.sawerna-card__choice--sample, a.sawerna-card__choice:not(.sawerna-card__choice--more)').length, more: r.querySelector('.sawerna-card__choice--more')?.textContent.trim() || '' })));
			for (const row of rows) {
				expect(row.buttons).toBeLessThanOrEqual(3);
				expect(row.samples, 'fabric-sample dots').toBe(0);
				if (row.more) {
					expect(row.more).toMatch(/^\+\d+$/);
					expect(row.buttons, '"+N" without a photo dot').toBeGreaterThan(0);
				}
			}
			await noHorizontalOverflow(page);
			await page.waitForTimeout(300);
			expect(errors, errors.join('\n')).toEqual([]);
		});
	}
});

// "Dekoratiivpadi Kera" bug: a variation without its own photo (or with the parent's main image) is not a colour photo.
// Data from the fixture endpoint ?sawerna_test=kera_setup (removed again in afterAll): fabrics A, B with own photos,
// C with a fabric sample only, D with nothing, E whose variation image is the parent's main image (178).
test.describe('card colour photos (Kera)', () => {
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

	test('archive card shows only the own colour photos', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
		const errors = watchErrors(page);
		await page.goto(kera.category, { waitUntil: 'load' });
		const card = page.locator(`[data-card-b][data-product-id="${kera.product}"]`);
		await expect(card).toHaveCount(1);
		const choices = card.locator('button[data-card-choice]');
		await expect(choices).toHaveCount(2); // A and B; E (parent's main image) is not a colour photo.
		const sources = await choices.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src') || ''));
		expect(sources.filter((src) => src.includes(PARENT_FILE))).toEqual([]);
		await expect(card.locator('.sawerna-card__choice--more')).toHaveText('+3');
		expect(errors).toEqual([]);
	});
});

// Colour row = real variation photos only. Data from ?sawerna_test=cardphoto_setup (removed again in afterAll):
// "photos" A, B, H, I own photos + C (fabric sample only) + D (nothing); "nophoto" C, D and F + G sharing one photo;
// "single" C only. Attachment 178 is every parent's main image, 179 is C's fabric sample.
test.describe('card colour row: real photos only', () => {
	let data = null;
	const PARENT_FILE = 'Aspen-OE-XL'; // 178.
	const SAMPLE_FILE = 'Nurgadiivan-ASPEN-M-veeb'; // 179.
	const card = (page, key) => page.locator(`[data-card-b][data-product-id="${data.products[key]}"]`);

	test.beforeAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		const response = await request.get('/?sawerna_test=cardphoto_setup');
		expect(response.ok()).toBeTruthy();
		data = await response.json();
	});

	test.afterAll(async ({ request }, testInfo) => {
		if (testInfo.project.name !== 'desktop') return;
		await request.get('/?sawerna_test=cardphoto_cleanup');
	});

	test.beforeEach(async ({}, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'data set up once (desktop)');
	});

	test('photos: three photo dots, no sample dot, "+3" counts the extra photo and the colours without a photo', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto(data.category, { waitUntil: 'load' });
		const photos = card(page, 'photos');
		await expect(photos).toHaveCount(1);
		const choices = photos.locator('button[data-card-choice]');
		await expect(choices).toHaveCount(3);
		await expect(photos.locator('.sawerna-card__choice--sample')).toHaveCount(0);
		await expect(photos.locator('a.sawerna-card__choice:not(.sawerna-card__choice--more)')).toHaveCount(0);
		await expect(photos.locator('.sawerna-card__colors-link')).toHaveCount(0);
		// 6 sellable colours - 3 shown = I (4th photo) + C + D.
		await expect(photos.locator('.sawerna-card__choice--more')).toHaveText('+3');
		await expect(photos.locator('.sawerna-card__choice--more')).toHaveAttribute('aria-label', /Vaata kõiki 6 valikut/);
		const labels = await choices.evaluateAll((list) => list.map((b) => b.getAttribute('title')));
		for (const label of labels) expect(['Test Foto A', 'Test Foto B', 'Test Foto H', 'Test Foto I']).toContain(label);
		const sources = await choices.locator('img').evaluateAll((imgs) => imgs.map((img) => (img.getAttribute('src') || '') + ' ' + (img.getAttribute('srcset') || '')));
		expect(sources.filter((src) => src.includes(PARENT_FILE) || src.includes(SAMPLE_FILE))).toEqual([]);

		// The thumbnail swaps the card photo + link and never navigates.
		await photos.scrollIntoViewIfNeeded();
		const target = choices.nth(1);
		const choice = JSON.parse(await target.getAttribute('data-card-choice'));
		const url = page.url();
		await target.click();
		await expect(target).toHaveAttribute('aria-pressed', 'true');
		await expect(photos.locator('img.sawerna-card__img')).toHaveAttribute('src', choice.src);
		const slug = 'sawerna-test-cardphoto-' + (await target.getAttribute('title')).slice(-1).toLowerCase();
		await expect(photos.locator('a.sawerna-card__link')).toHaveAttribute('href', new RegExp(`[?&]attribute_pa_kangas=${slug}`));
		expect(page.url()).toBe(url);
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('no real photo (sample only, nothing, shared photo): no dot row, only the "Vaata värve" link', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto(data.category, { waitUntil: 'load' });
		const nophoto = card(page, 'nophoto');
		await expect(nophoto).toHaveCount(1);
		await expect(nophoto.locator('.sawerna-card__choice')).toHaveCount(0); // No photo, sample or "+N" dot.
		await expect(nophoto.locator('.sawerna-card__choices img')).toHaveCount(0);
		await expect(nophoto.locator('.sawerna-card__colors-link')).toHaveText('Vaata värve');
		await expect(nophoto.locator('.sawerna-card__colors-link')).toHaveAttribute('aria-label', /Vaata kõiki 4 valikut/);

		// One colour without a photo: no row and no link.
		const single = card(page, 'single');
		await expect(single).toHaveCount(1);
		await expect(single.locator('.sawerna-card__choices')).toHaveCount(0);
		expect(errors, errors.join('\n')).toEqual([]);
	});
});
