// Homepage product sliders with the new product card ("Lehe valikud → Pood → Uus tootekaart avalehe slaiderites").
// Every slider shows the card; rows line up across slides (the track is one CSS grid); colour thumbnails swap
// the card without moving the slider or navigating; arrows still work. Runs at 1440, 1280, 768 and 390, for both
// homepage designs ("Lehe valikud → Avaleht → Uus avalehe kujundus", fixture cookie sawerna_test_home=old|new, no DB
// write). The new design shows the product sliders only when switched on in its section list, so the new-design run
// injects settings with all four sliders on (cookie sawerna_test_home_design) and also checks the "Sawerna valik" grid.
const { test, expect } = require('@playwright/test');
const { watchErrors } = require('./helpers');
const installFixture = require('../global-setup');

// The fixture mu-plugin is shared with other spec runs, whose teardown may remove it mid-run: put it back if missing.
test.beforeEach(async () => {
	if (!require('fs').existsSync(installFixture.target)) await installFixture();
});

const WIDTHS = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 860 },
	{ width: 768, height: 1024 },
	{ width: 390, height: 844 },
];

// Visible slides of a slider: inside the viewport box horizontally.
async function visibleRowTops(slider, selector) {
	return slider.evaluate((root, sel) => {
		const view = root.querySelector('.sawerna-home-products__viewport').getBoundingClientRect();
		return [...root.querySelectorAll('.sawerna-home-products__item')]
			.filter((item) => {
				const r = item.getBoundingClientRect();
				return r.left >= view.left - 1 && r.right <= view.right + 1;
			})
			.map((item) => item.querySelector(sel))
			.filter(Boolean)
			.map((el) => Math.round(el.getBoundingClientRect().top));
	}, selector);
}

async function trackX(slider) {
	return slider.locator('[data-home-products-track="1"]').evaluate((t) => new DOMMatrixReadOnly(getComputedStyle(t).transform).m41);
}

const BASE = process.env.BASE_URL || 'https://sawernau.local';

// New design settings for this run: the four product sliders switched on (products come from the stored homepage options).
const NEW_DESIGN = {
	enabled: 1,
	order: ['categories', 'picks', 'new_products', 'sale', 'best_sellers', 'factory_products', 'factory', 'shops'],
	visible: { categories: 1, picks: 1, new_products: 1, sale: 1, best_sellers: 1, factory_products: 1, factory: 1, shops: 1 },
	blog: 1,
	categories: { heading: 'Tootekategooriad', limit: 6 },
	picks: { heading: 'Sawerna valik' },
	sliders: {
		new_products: { heading: 'Uued tooted Sawernas', link_text: 'Näita rohkem' },
		sale: { heading: 'Sooduskampaania', link_text: 'Näita kõiki' },
		best_sellers: { heading: 'Klientide poolt enim ostetud', link_text: 'Näita rohkem' },
		factory_products: { heading: 'Sawerna oma tehase tooted', link_text: 'Näita rohkem' },
	},
};

for (const mode of ['old', 'new'])
for (const vp of WIDTHS) {
	test.describe(`homepage sliders (${mode} design) @${vp.width}`, () => {
		test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width <= 400, hasTouch: vp.width <= 400 });

		test.beforeEach(async ({ context }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'widths are set per describe');
			const cookies = [{ name: 'sawerna_test_home', value: mode, url: BASE }];
			if (mode === 'new') cookies.push({ name: 'sawerna_test_home_design', value: encodeURIComponent(JSON.stringify(NEW_DESIGN)), url: BASE });
			await context.addCookies(cookies);
		});

		if (mode === 'new') {
			test('new design: sliders sit in the new markup, "Sawerna valik" grid rows line up', async ({ page }) => {
				const errors = watchErrors(page);
				await page.goto('/', { waitUntil: 'load' });
				await expect(page.locator('main.sawerna-hp')).toHaveCount(1);
				await expect(page.locator('.sawerna-hp-slider [data-home-products-slider="1"]')).toHaveCount(4);
				await expect(page.locator('.sawerna-homepage, .sawerna-home-hero')).toHaveCount(0);

				const grid = page.locator('.sawerna-hp-picks');
				const cards = grid.locator('> [data-card-b]');
				expect(await cards.count()).toBeGreaterThan(1);
				await grid.scrollIntoViewIfNeeded();
				for (const sel of ['.sawerna-card__title', '.sawerna-card__price', '.sawerna-card__availability']) {
					// Cards in the same grid row: tops of each card line equal.
					const rows = await grid.evaluate((root, s) => {
						const byRow = {};
						for (const card of root.children) {
							const el = card.querySelector(s);
							if (!el) continue;
							const row = Math.round(card.getBoundingClientRect().top);
							(byRow[row] = byRow[row] || []).push(Math.round(el.getBoundingClientRect().top));
						}
						return Object.values(byRow).filter((tops) => tops.length > 1);
					}, sel);
					expect(rows.length, `rows with several cards (${sel})`).toBeGreaterThan(0);
					for (const tops of rows) expect(Math.max(...tops) - Math.min(...tops), `${sel} aligned`).toBeLessThanOrEqual(1);
				}
				await expect(grid.locator('.sawerna-card.has-hover-image')).toHaveCount(0);
				expect(errors, errors.join('\n')).toEqual([]);
			});
		}

		test('every slider uses the new card, rows line up, no overflow, no errors', async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto('/', { waitUntil: 'load' });

			const sliders = page.locator('[data-home-products-slider="1"]');
			const count = await sliders.count();
			expect(count).toBeGreaterThan(3);

			for (let i = 0; i < count; i++) {
				const slider = sliders.nth(i);
				const items = await slider.locator('.sawerna-home-products__item').count();
				await expect(slider.locator('.sawerna-home-products__item > [data-card-b]')).toHaveCount(items);
				await expect(slider.locator('[data-home-products-track="1"]')).toHaveClass(/sawerna-card-track/);

				// Hidden recommendation tabs are checked after activating them below.
				if (!(await slider.isVisible())) continue;
				await slider.scrollIntoViewIfNeeded();
				for (const sel of ['.sawerna-card__title', '.sawerna-card__price', '.sawerna-card__availability']) {
					const tops = await visibleRowTops(slider, sel);
					expect(tops.length, `visible slides in slider ${i}`).toBeGreaterThan(1);
					expect(Math.max(...tops) - Math.min(...tops), `${sel} aligned in slider ${i}`).toBeLessThanOrEqual(1);
				}
			}

			// Recommendation tabs: the second tab's slider is aligned once shown.
			const tab = page.locator('[data-home-recommendations-tab="1"]');
			if (await tab.count()) {
				await tab.click();
				const panel = page.locator('[data-home-recommendations-panel="1"] [data-home-products-slider="1"]');
				await expect(panel).toBeVisible();
				const tops = await visibleRowTops(panel, '.sawerna-card__price');
				expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
			}

			// Every card image is responsive.
			const missing = await page.locator('[data-card-b] img.sawerna-card__img, [data-card-b] img.sawerna-card__choice-img').evaluateAll((imgs) => imgs.filter((i) => !i.getAttribute('srcset') || !i.getAttribute('sizes')).length);
			expect(missing).toBe(0);

			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			expect(overflow).toBeLessThanOrEqual(0);
			await page.waitForTimeout(300);
			expect(errors, errors.join('\n')).toEqual([]);
		});

		test('arrows still slide, without changing the slider height', async ({ page }) => {
			await page.goto('/', { waitUntil: 'load' });
			const slider = page.locator('[data-home-products-slider="1"]:visible').filter({ has: page.locator('[data-home-products-nav="1"]:not([hidden])') }).first();
			await slider.scrollIntoViewIfNeeded();
			const track = slider.locator('[data-home-products-track="1"]');
			const heightBefore = (await track.boundingBox()).height;
			expect(await trackX(slider)).toBe(0);

			await slider.locator('[data-home-products-next="1"]').click();
			await expect.poll(() => trackX(slider)).toBeLessThan(0);
			await page.waitForTimeout(500); // Transition.
			expect(Math.abs((await track.boundingBox()).height - heightBefore)).toBeLessThanOrEqual(1);
			const tops = await visibleRowTops(slider, '.sawerna-card__price');
			expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);

			await slider.locator('[data-home-products-prev="1"]').click();
			await expect.poll(() => trackX(slider)).toBe(0);
		});

		test('a colour thumbnail swaps the card without moving the slider or navigating; keyboard works', async ({ page }) => {
			const errors = watchErrors(page);
			await page.goto('/', { waitUntil: 'load' });

			// First visible slide that has colour photo buttons.
			const card = page.locator('[data-home-products-slider="1"]:visible .sawerna-home-products__item [data-card-b]').filter({ has: page.locator('button[data-card-choice]') }).first();
			await expect(card).toHaveCount(1);
			const slider = card.locator('xpath=ancestor::*[@data-home-products-slider="1"][1]');
			await card.scrollIntoViewIfNeeded();

			// Bring the slide into view with the arrows if needed.
			for (let i = 0; i < 12; i++) {
				const inView = await card.evaluate((c) => {
					const v = c.closest('.sawerna-home-products__viewport').getBoundingClientRect();
					const r = c.getBoundingClientRect();
					return r.left >= v.left - 1 && r.right <= v.right + 1;
				});
				if (inView) break;
				await slider.locator('[data-home-products-next="1"]').click();
				await page.waitForTimeout(500);
			}

			const x = await trackX(slider);
			const url = page.url();
			const buttons = card.locator('button[data-card-choice]');
			const choice = (await buttons.count()) > 1 ? buttons.nth(1) : buttons.first();
			const data = JSON.parse(await choice.getAttribute('data-card-choice'));
			await choice.click();
			await expect(choice).toHaveAttribute('aria-pressed', 'true');
			await expect(card.locator('img.sawerna-card__img')).toHaveAttribute('src', data.src);
			await expect(card.locator('a.sawerna-card__link')).toHaveAttribute('href', data.href);
			await page.waitForTimeout(500);
			expect(await trackX(slider), 'thumbnail click must not move the slider').toBe(x);
			expect(page.url(), 'thumbnail click must not navigate').toBe(url);

			// Keyboard: link → Tab (past an optional "N varianti laos" link) → first thumbnail → Enter.
			await card.locator('a.sawerna-card__link').focus();
			const first = card.locator('button[data-card-choice]').first();
			for (let i = 0; i < 3 && !(await first.evaluate((el) => el === document.activeElement)); i++) {
				await page.keyboard.press('Tab');
			}
			await expect(first).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(first).toHaveAttribute('aria-pressed', 'true');
			expect(page.url()).toBe(url);
			expect(errors, errors.join('\n')).toEqual([]);
		});
	});
}
