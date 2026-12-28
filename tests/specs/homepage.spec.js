// Homepage, new design (client prototype) at 1440, 1280, 768 and 390.
// Data comes from "Lehe valikud → Avaleht": the test injects known settings through the fixture cookies
// sawerna_test_home_design / sawerna_test_home_slides (sanitized by the real callbacks, no DB write) and checks
// that every section renders exactly that data. sawerna_test_home=old|new forces the design toggle.
const { test, expect } = require('@playwright/test');
const { watchErrors } = require('./helpers');
const installFixture = require('../global-setup');

// The fixture mu-plugin is shared with other spec runs, whose teardown may remove it mid-run: put it back if missing.
test.beforeEach(async () => {
	if (!require('fs').existsSync(installFixture.target)) await installFixture();
});

const BASE = process.env.BASE_URL || 'https://sawernau.local';
const WIDTHS = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 860 },
	{ width: 768, height: 1024 },
	{ width: 390, height: 844 },
];

let demo; // Built once from the site's REST API (media, categories, products).

async function json(request, path) {
	const res = await request.get(BASE + path, { ignoreHTTPSErrors: true });
	expect(res.ok(), path).toBeTruthy();
	return res.json();
}

async function buildDemo(request) {
	// Three batched REST calls (slug lists), so the lookup stays fast on a loaded machine.
	const mediaSlugs = ['gamma', 'hero04', 'hero07', 'home03', 'p12-5', 'extra28', 'kat-diivanid', 'kat-voodid', 'kat-madratsid', 'kat-lauad', 'kat-toolid', 'kat-vaibad'];
	const media = {};
	for (const row of await json(request, `/wp-json/wp/v2/media?per_page=50&slug=${mediaSlugs.join(',')}&_fields=id,slug`)) media[row.slug] = row.id;
	const missing = mediaSlugs.filter((slug) => !media[slug]);
	test.skip(missing.length > 0, `demo images missing from the media library: ${missing.join(', ')}`);
	const catSlugs = ['diivanid', 'voodid', 'madratsid', 'lauad', 'toolid', 'vaibad', 'soogilauad'];
	const cats = {};
	for (const row of await json(request, `/wp-json/wp/v2/product_cat?per_page=50&slug=${catSlugs.join(',')}&_fields=id,link,name,slug`)) cats[row.slug] = row;
	test.skip(catSlugs.some((slug) => !cats[slug]), 'demo categories missing');
	const products = (await json(request, '/wp-json/wc/store/v1/products?per_page=12&_fields=id,images')).filter((p) => p.images && p.images.length).slice(0, 4);
	test.skip(products.length < 4, 'need 4 products with images');

	const tiles = ['diivanid', 'voodid', 'madratsid', 'lauad', 'toolid', 'vaibad'].map((slug, i) => ({
		term_id: cats[slug].id,
		image_id: media['kat-' + slug],
		label: i === 0 ? 'Diivanid ja tugitoolid' : '',
	}));
	const design = {
		enabled: 1,
		autoplay: 0,
		autoplay_delay: 7,
		order: ['categories', 'picks', 'factory', 'shops', 'new_products', 'sale', 'best_sellers', 'factory_products'],
		visible: { categories: 1, picks: 1, factory: 1, shops: 1 },
		blog: 1,
		categories: { heading: 'Tootekategooriad', link_text: 'Kõik tooted', link_url: BASE + '/shop/', limit: 6, tiles },
		picks: { heading: 'Sawerna valik', link_text: 'Sisustusideed', link_url: BASE + '/blogi/', product_ids: products.map((p) => p.id) },
		factory: { image_id: media['p12-5'], heading: 'Meie pere tehas Savernas', text: 'Meie peres on mööblit tehtud juba kolm põlvkonda.', link_text: 'Tutvu voodiga „Tommy“', link_url: BASE + '/meist/', signature: 1 },
		shops: { image_id: media.extra28, heading: 'Tule ja proovi ise', text: 'Tule istu, võrdle ja küsi meilt nõu.', button_text: 'Leia salong', button_url: BASE + '/kontakt/' },
		sliders: {},
	};
	const slides = [
		{ image_id: media.gamma, mobile_image_id: media.home03, title: 'Ruumi koos\nolla.', text: '', button_text: 'Vaata diivaneid', button_url: cats.diivanid.link, tone: 'dark', focus: 50 },
		{ image_id: media.hero04, mobile_image_id: 0, title: 'Õhtuks oma\nvoodisse.', text: '', button_text: 'Vaata voodeid', button_url: cats.voodid.link, tone: 'light', focus: 50 },
		{ image_id: media.hero07, mobile_image_id: 0, title: 'Ühe laua\nümber.', text: '', button_text: 'Vaata söögilaudu', button_url: cats.soogilauad.link, tone: 'dark-strong', focus: 59 },
	];
	return { design, slides, cats, products, tiles };
}

async function useHome(context, { design, slides, mode = 'new', extra = {} } = {}) {
	const cookies = [{ name: 'sawerna_test_home', value: mode }];
	if (design) cookies.push({ name: 'sawerna_test_home_design', value: encodeURIComponent(JSON.stringify(design)) });
	if (slides) cookies.push({ name: 'sawerna_test_home_slides', value: encodeURIComponent(JSON.stringify(slides)) });
	for (const [name, value] of Object.entries(extra)) cookies.push({ name, value });
	await context.addCookies(cookies.map((c) => ({ ...c, url: BASE })));
}

const activeIndex = (page) => page.locator('[data-hp-slide].is-active').getAttribute('data-hp-slide').then(Number);

for (const vp of WIDTHS) {
	test.describe(`homepage new design @${vp.width}`, () => {
		test.use({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.width <= 400, hasTouch: vp.width <= 400 });

		test.beforeEach(async ({ request }, testInfo) => {
			test.skip(testInfo.project.name !== 'desktop', 'widths are set per describe');
			if (!demo) demo = await buildDemo(request);
		});

		test('every section renders from the admin data, blog last, LCP image eager, no overflow or errors', async ({ page, context }) => {
			const errors = watchErrors(page);
			await useHome(context, { design: demo.design, slides: demo.slides, extra: { sawerna_test_queries: '1' } });
			const response = await page.goto('/', { waitUntil: 'load' });

			// Hero: three slides from the data, the first heading is the only H1.
			const slides = page.locator('[data-hp-slide]');
			await expect(slides).toHaveCount(3);
			await expect(page.locator('h1')).toHaveCount(1);
			await expect(page.locator('h1')).toHaveText('Ruumi koos olla.');
			await expect(slides.nth(0).locator('.sawerna-hp-hero__cta')).toHaveAttribute('href', demo.slides[0].button_url);
			await expect(slides.nth(1)).toHaveAttribute('inert', '');
			await expect(slides.nth(1)).toHaveClass(/sawerna-hp-hero__slide--light/);
			await expect(slides.nth(2)).toHaveAttribute('style', /--sawerna-hp-focus: 59%/);
			await expect(slides.nth(0).locator('source[media="(max-width: 700px)"]')).toHaveCount(1);

			// LCP image: eager + high priority + responsive; every other image of the page content is lazy.
			const lcp = slides.nth(0).locator('img.sawerna-hp-hero__img');
			await expect(lcp).toHaveAttribute('loading', 'eager');
			await expect(lcp).toHaveAttribute('fetchpriority', 'high');
			expect(await lcp.getAttribute('srcset')).toBeTruthy();
			await expect(lcp).toHaveAttribute('sizes', '100vw');
			const notLazy = await page.locator('main img').evaluateAll((imgs) => imgs.slice(1).filter((i) => i.getAttribute('loading') !== 'lazy').map((i) => i.currentSrc || i.src));
			expect(notLazy, 'images after the LCP image must be lazy').toEqual([]);

			// Category tiles: data order, label override, links to the categories.
			const tiles = page.locator('.sawerna-hp-tiles__link');
			await expect(tiles).toHaveCount(6);
			await expect(page.locator('#sawerna-hp-cats-title')).toHaveText('Tootekategooriad');
			await expect(tiles.nth(0).locator('.sawerna-hp-tiles__name')).toHaveText('Diivanid ja tugitoolid');
			await expect(tiles.nth(1)).toHaveAttribute('href', demo.cats.voodid.link);
			await expect(tiles.nth(5)).toHaveAttribute('href', demo.cats.vaibad.link);
			await expect(tiles.nth(2).locator('img')).toHaveCount(1);

			// "Sawerna valik": the picked products in the picked order.
			const ids = await page.locator('.sawerna-hp-picks > [data-product-id]').evaluateAll((cards) => cards.map((c) => Number(c.getAttribute('data-product-id'))));
			expect(ids).toEqual(demo.design.picks.product_ids);
			await expect(page.locator('.sawerna-hp-picks .sawerna-card.has-hover-image')).toHaveCount(0);

			// Factory story and showrooms.
			await expect(page.locator('#sawerna-hp-factory-title')).toHaveText(demo.design.factory.heading);
			await expect(page.locator('.sawerna-hp-story--factory .sawerna-hp-story__link')).toHaveAttribute('href', demo.design.factory.link_url);
			await expect(page.locator('.sawerna-hp-story--factory .sawerna-hp-story__mark')).toHaveCount(1);
			await expect(page.locator('.sawerna-hp-story--factory img.sawerna-hp-story__img')).toHaveCount(1);
			await expect(page.locator('#sawerna-hp-shops-title')).toHaveText(demo.design.shops.heading);
			await expect(page.locator('.sawerna-hp-story__button')).toHaveAttribute('href', demo.design.shops.button_url);

			// Sections in admin order, blog last.
			const order = await page.locator('main.sawerna-hp > section').evaluateAll((s) => s.map((el) => el.className));
			expect(order[0]).toContain('sawerna-hp-hero');
			expect(order[1]).toContain('sawerna-hp-cats');
			expect(order[2]).toContain('sawerna-hp-picks-section');
			expect(order.at(-1)).toContain('sawerna-hp-blog');
			await expect(page.locator('.sawerna-hp-blog__item')).not.toHaveCount(0);

			// Heading levels never skip (h1 → h2 → h3) in the visible content.
			const levels = await page.locator('main h1, main h2, main h3, main h4').evaluateAll((hs) => hs.filter((h) => !h.closest('[inert]')).map((h) => Number(h.tagName[1])));
			expect(levels[0]).toBe(1);
			for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `heading ${i}`).toBeLessThanOrEqual(1);

			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(overflow).toBeLessThanOrEqual(0);
			const queries = Number(((await response.text()).match(/sawerna-queries:(\d+)/) || [])[1]);
			console.log(`[homepage @${vp.width}] queries: ${queries}`);
			await page.waitForTimeout(300);
			expect(errors, errors.join('\n')).toEqual([]);
		});

		test('hero slider works with mouse, keyboard and swipe; no autoplay by default', async ({ page, context }) => {
			await useHome(context, { design: demo.design, slides: demo.slides });
			await page.goto('/', { waitUntil: 'load' });
			const hero = page.locator('[data-hp-hero="1"]');
			await expect(hero).not.toHaveAttribute('data-hp-autoplay', /.*/);
			expect(await activeIndex(page)).toBe(0);

			// Mouse: arrows and slide bars (buttons with labels and pressed state).
			await page.locator('[data-hp-shift="1"]').click();
			expect(await activeIndex(page)).toBe(1);
			await expect(page.locator('[data-hp-dot="1"]')).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator('[data-hp-slide="0"]')).toHaveAttribute('aria-hidden', 'true');
			await expect(hero).toHaveAttribute('data-tone', 'light');
			await page.locator('[data-hp-dot="2"]').click();
			expect(await activeIndex(page)).toBe(2);
			await page.locator('[data-hp-shift="1"]').click();
			expect(await activeIndex(page)).toBe(0); // Wraps.
			for (const b of await page.locator('.sawerna-hp-hero button').all()) {
				if (await b.isVisible()) expect((await b.getAttribute('aria-label')) || '').not.toBe('');
			}

			// Keyboard: arrow keys inside the slider, focus follows the slide bar.
			await page.locator('[data-hp-dot="0"]').focus();
			await page.keyboard.press('ArrowRight');
			expect(await activeIndex(page)).toBe(1);
			await expect(page.locator('[data-hp-dot="1"]')).toBeFocused();
			await page.keyboard.press('ArrowLeft');
			await page.keyboard.press('ArrowLeft');
			expect(await activeIndex(page)).toBe(2);
			await expect(page.locator('.sawerna-hp-live, [data-hp-live="1"]')).toContainText('3 / 3');
			await page.locator('[data-hp-slide="2"] .sawerna-hp-hero__cta').focus();
			await page.keyboard.press('ArrowRight');
			await expect(page.locator('[data-hp-slide="0"] .sawerna-hp-hero__cta')).toBeFocused();

			// Swipe (touch): left goes forward, right goes back, vertical does nothing.
			const box = await page.locator('[data-hp-slides="1"]').boundingBox();
			const cdp = await context.newCDPSession(page);
			await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
			const swipe = async (x1, y1, x2, y2) => {
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
				for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * i) / 5, y: y1 + ((y2 - y1) * i) / 5 }] });
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
				await page.waitForTimeout(100);
			};
			const y = box.y + Math.min(box.height / 2, 150);
			const start = await activeIndex(page);
			await swipe(box.x + box.width * 0.8, y, box.x + box.width * 0.2, y);
			expect(await activeIndex(page)).toBe((start + 1) % 3);
			await swipe(box.x + box.width * 0.2, y, box.x + box.width * 0.8, y);
			expect(await activeIndex(page)).toBe(start);

			// No autoplay: still on the same slide after a while.
			await page.waitForTimeout(1500);
			expect(await activeIndex(page)).toBe(start);
		});

		test('toggle off renders the previous homepage markup', async ({ page, context }) => {
			const errors = watchErrors(page);
			await useHome(context, { mode: 'old' });
			await page.goto('/', { waitUntil: 'load' });
			await expect(page.locator('main.sawerna-homepage')).toHaveCount(1);
			await expect(page.locator('.sawerna-hp, [data-hp-hero]')).toHaveCount(0);
			await expect(page.locator('.sawerna-home-hero__lane--wide')).toHaveCount(1);
			await expect(page.locator('.sawerna-home-hero__lane--narrow')).toHaveCount(1);
			await expect(page.locator('.sawerna-homepage__categories')).toHaveCount(1);
			await expect(page.locator('link#sawerna-homepage-css')).toHaveCount(1);
			await expect(page.locator('link#sawerna-home-design-css')).toHaveCount(0);
			await expect(page.locator('script#sawerna-home-design-js')).toHaveCount(0);
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(overflow).toBeLessThanOrEqual(0);
			expect(errors, errors.join('\n')).toEqual([]);
		});
	});
}

test.describe('homepage new design: settings', () => {
	test.use({ viewport: { width: 1440, height: 900 } });

	test.beforeEach(async ({ request }, testInfo) => {
		test.skip(testInfo.project.name !== 'desktop', 'desktop only');
		if (!demo) demo = await buildDemo(request);
	});

	test('section order and switches from the admin data', async ({ page, context }) => {
		const design = { ...demo.design, order: ['shops', 'factory', 'categories', 'picks', 'new_products', 'sale', 'best_sellers', 'factory_products'], visible: { shops: 1, factory: 1, categories: 1, picks: 0, new_products: 1 } };
		await useHome(context, { design, slides: demo.slides });
		await page.goto('/', { waitUntil: 'load' });
		const order = await page.locator('main.sawerna-hp > section').evaluateAll((s) => s.map((el) => el.className));
		expect(order[1]).toContain('sawerna-hp-story-section');
		await expect(page.locator('main > section').nth(1).locator('.sawerna-hp-story--shops')).toHaveCount(1);
		await expect(page.locator('.sawerna-hp-picks')).toHaveCount(0);
		// The previous design's "Uued tooted" slider, switched on for the new design, uses the shared slider + card.
		await expect(page.locator('.sawerna-hp-slider [data-home-products-slider="1"]')).toHaveCount(1);
		await expect(page.locator('link#sawerna-homepage-css')).toHaveCount(1);
		expect(order.at(-1)).toContain('sawerna-hp-blog');
	});

	test('autoplay: runs when enabled, pause button stops it, reduced motion never starts it', async ({ page, context, browser }) => {
		const design = { ...demo.design, autoplay: 1, autoplay_delay: 4 };
		await useHome(context, { design, slides: demo.slides });
		await page.goto('/', { waitUntil: 'load' });
		const pause = page.locator('[data-hp-pause="1"]');
		await expect(pause).toBeVisible();
		await expect(pause).toHaveAttribute('aria-label', /Peata/);
		await page.mouse.move(5, 890); // Away from the slider (hover pauses).
		await expect.poll(() => activeIndex(page), { timeout: 7000 }).toBe(1);
		await pause.click();
		await expect(pause).toHaveAttribute('aria-label', /Jätka/);
		await page.mouse.move(5, 890);
		await page.locator('body').focus().catch(() => {});
		const stoppedAt = await activeIndex(page);
		await page.waitForTimeout(5000);
		expect(await activeIndex(page)).toBe(stoppedAt);

		const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
		await useHome(reduced, { design, slides: demo.slides });
		const p2 = await reduced.newPage();
		await p2.goto(BASE + '/', { waitUntil: 'load' });
		await expect(p2.locator('[data-hp-pause="1"]')).toBeHidden();
		await p2.waitForTimeout(5000);
		expect(await activeIndex(p2)).toBe(0);
		await reduced.close();
	});
});
