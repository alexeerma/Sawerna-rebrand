// Desktop mega menu "Kategooriad piltidega" panels (sawerna-core/includes/mega-menu.php, js/mega-panel.js).
// Needs a header_mega_menu with at least one top-level item set to "Kategooriad piltidega"
// that has columns, an HTML block and footer quick links (the local demo menu does).
// Screenshots: SHOTS_DIR (default test-results/mega-menu).
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const { watchErrors } = require('./helpers');

const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, '..', 'test-results', 'mega-menu');
fs.mkdirSync(SHOTS, { recursive: true });

const BAR = '.sawerna-header__mega-menu-nav .sawerna-mega-menu';
const TRIGGER = `${BAR} .sawerna-mega-menu__trigger`;

// Overrides mega menu item fields for the next requests (test fixture cookie sawerna_menu_meta).
async function setMeta(context, meta) {
	await context.addCookies([{ name: 'sawerna_menu_meta', value: encodeURIComponent(JSON.stringify(meta)), url: test.info().project.use.baseURL }]);
}

async function noHorizontalOverflow(page) {
	const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
	expect(sw, 'horizontal overflow').toBeLessThanOrEqual(cw);
}

test.describe('desktop', () => {
	test.skip(({ isMobile }) => isMobile, 'desktop mega menu');

	for (const width of [1440, 1280]) {
		test(`hover opens the panel with columns, picks and footer (${width})`, async ({ page }) => {
			const errors = watchErrors(page);
			await page.setViewportSize({ width, height: 900 });
			await page.goto('/');

			const bar = page.locator(BAR);
			await expect(bar).toHaveClass(/sawerna-mega-menu--rich/);
			await expect(bar).toHaveClass(/is-enhanced/);

			// First item with icon + divider, last item with icon.
			const first = bar.locator(':scope > li').first();
			await expect(first).toHaveClass(/sawerna-mega-menu__item--divider/);
			await expect(first.locator('svg.sawerna-menu-icon')).toHaveCount(1);
			await expect(bar.locator(':scope > li').last().locator('svg.sawerna-menu-icon')).toHaveCount(1);

			const trigger = page.locator(TRIGGER).first();
			const panel = page.locator('#' + (await trigger.getAttribute('aria-controls')));
			await expect(panel).toBeHidden();
			// Served lazy (the script switches them to eager on hover intent / open).
			for (const img of await panel.locator('.sawerna-mega-panel__column img').all()) {
				expect(await img.getAttribute('loading')).toBe('lazy');
			}

			await trigger.hover();
			await expect(trigger).toHaveAttribute('aria-expanded', 'true');
			await expect(panel).toBeVisible();

			// Columns: image, title, links.
			const columns = panel.locator('.sawerna-mega-panel__column');
			expect(await columns.count()).toBeGreaterThanOrEqual(2);
			for (const col of await columns.all()) {
				await expect(col.locator('.sawerna-mega-panel__title')).not.toBeEmpty();
				expect(await col.locator('.sawerna-mega-panel__link').count()).toBeGreaterThan(0);
			}

			// Images: lazy, with srcset, and actually loaded.
			const images = panel.locator('img');
			expect(await images.count()).toBeGreaterThan(0);
			for (const img of await images.all()) {
				expect(await img.getAttribute('srcset'), 'srcset').toBeTruthy();
			}
			await expect.poll(async () => panel.locator('img').evaluateAll((list) => list.every((i) => i.complete && i.naturalWidth > 0)), { timeout: 10000 }).toBe(true);

			// Right column: heading + products with category and dimension line.
			const aside = panel.locator('.sawerna-mega-panel__aside');
			await expect(aside.locator('.sawerna-menu-products-heading')).toHaveText(/\S/);
			const picks = aside.locator('a.sawerna-menu-product');
			expect(await picks.count()).toBeGreaterThan(0);
			await expect(aside.locator('.sawerna-menu-product__dimensions').first()).toHaveText(/^\d+(?:[.,]\d+)?(?:–\d+)? × \d+(?:[.,]\d+)?(?:–\d+)? \S+$/);
			await expect(aside.locator('.sawerna-menu-product__category').first()).toHaveText(/\S/);

			// Footer: "Kõik …", quick links with icons, close button.
			await expect(panel.locator('.sawerna-mega-panel__all')).toHaveText(/^Kõik /);
			const quick = panel.locator('.sawerna-mega-panel__quicklink');
			expect(await quick.count()).toBeGreaterThan(0);
			for (const q of await quick.all()) await expect(q.locator('svg')).toHaveCount(1);

			// Panel stays inside the viewport, no horizontal scroll.
			const box = await panel.boundingBox();
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
			await noHorizontalOverflow(page);
			await page.mouse.move(width / 2, box.y + 40);
			await page.waitForTimeout(400);
			await expect(panel, 'stays open while the pointer is inside').toBeVisible();
			await page.screenshot({ path: path.join(SHOTS, `mega-open-${width}.png`) });

			// Close button.
			await panel.locator('.sawerna-mega-panel__close').click();
			await expect(panel).toBeHidden();
			await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			await expect(trigger).toBeFocused();

			// Hover intent: leaving closes after a short delay.
			await trigger.hover();
			await expect(panel).toBeVisible();
			await page.mouse.move(width / 2, 860);
			await expect(panel).toBeHidden();

			expect(errors, errors.join('\n')).toEqual([]);
		});
	}

	for (const width of [1440, 1280]) test(`every panel: columns with images, picks, footer (${width})`, async ({ page }) => {
		const errors = watchErrors(page);
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/');
		const triggers = await page.locator(TRIGGER).all();
		expect(triggers.length).toBeGreaterThan(1);
		for (const trigger of triggers) {
			const id = await trigger.getAttribute('aria-controls');
			const panel = page.locator('#' + id);
			await trigger.hover();
			await expect(panel).toBeVisible();
			expect(await page.locator('.sawerna-mega-panel:not([hidden])').count(), 'one panel at a time').toBe(1);
			expect(await panel.locator('.sawerna-mega-panel__column').count()).toBeGreaterThan(0);
			await expect(panel.locator('.sawerna-mega-panel__aside a.sawerna-menu-product').first()).toBeVisible();
			await expect(panel.locator('.sawerna-mega-panel__footer')).toHaveCount(1);
			await expect(panel.locator('.sawerna-mega-panel__all')).toHaveText(/^Kõik /);
			await expect.poll(async () => panel.locator('img').evaluateAll((l) => l.every((i) => i.complete && i.naturalWidth > 0)), { timeout: 10000 }).toBe(true);
			await noHorizontalOverflow(page);
			await page.screenshot({ path: path.join(SHOTS, `panel-${id.replace('sawerna-mega-panel-', '')}-${page.viewportSize().width}.png`) });
		}
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('footer toggle hides the footer of a panel', async ({ page, context }) => {
		await page.goto('/');
		const trigger = page.locator(TRIGGER).first();
		const itemId = (await trigger.getAttribute('aria-controls')).replace('sawerna-mega-panel-', '');
		await setMeta(context, { [itemId]: { no_footer: '1' } });
		await page.goto('/');
		await trigger.hover();
		const panel = page.locator('#sawerna-mega-panel-' + itemId);
		await expect(panel).toBeVisible();
		await expect(panel.locator('.sawerna-mega-panel__footer')).toHaveCount(0);
		expect(await panel.locator('.sawerna-mega-panel__column').count()).toBeGreaterThan(0);
		await page.keyboard.press('Escape');
		await expect(panel).toBeHidden();
	});

	const LINKS = [
		{ label: 'Testlink A', url: '/kontakt/', icon: 'pin' },
		{ label: 'Testlink B', url: '/blogi/', icon: '' },
	];

	test('footer links come from the item repeater, in order, with optional icon', async ({ page, context }) => {
		await page.goto('/');
		const trigger = page.locator(TRIGGER).nth(1);
		const itemId = (await trigger.getAttribute('aria-controls')).replace('sawerna-mega-panel-', '');
		await setMeta(context, { [itemId]: { footer_links: LINKS } });
		await page.goto('/');
		await page.locator(TRIGGER).nth(1).hover();
		const quick = page.locator(`#sawerna-mega-panel-${itemId} .sawerna-mega-panel__quicklink`);
		await expect(quick).toHaveCount(2);
		expect((await quick.allTextContents()).map((t) => t.trim())).toEqual(['Testlink A', 'Testlink B']);
		await expect(quick.nth(0).locator('svg')).toHaveCount(1);
		await expect(quick.nth(1).locator('svg')).toHaveCount(0);
		expect(await quick.nth(0).getAttribute('href')).toBe('/kontakt/');
		// Other panels keep their own links.
		const other = (await page.locator(TRIGGER).first().getAttribute('aria-controls'));
		expect(await page.locator(`#${other} .sawerna-mega-panel__quicklink`).allTextContents()).not.toContain('Testlink A');
	});

	test('classic layout: footer only with links or a "Kõik" text, close dismisses, toggle hides', async ({ page, context }) => {
		await page.goto('/');
		const itemId = (await page.locator(TRIGGER).nth(1).getAttribute('aria-controls')).replace('sawerna-mega-panel-', '');
		const li = page.locator(`${BAR} > #menu-item-${itemId}`);
		const sub = li.locator(':scope > .sub-menu');
		const slot = sub.locator(':scope > .sawerna-mega-menu__footer-slot');

		// Classic + repeater links: footer inside the CSS dropdown.
		await setMeta(context, { [itemId]: { layout: '', footer_links: LINKS } });
		await page.goto('/');
		await expect(li.locator(':scope > .sawerna-mega-panel')).toHaveCount(0);
		await li.locator(':scope > a').hover();
		await expect(sub).toBeVisible();
		await expect(slot.locator('.sawerna-mega-panel__quicklink')).toHaveCount(2);
		await expect(slot.locator('.sawerna-mega-panel__all')).toHaveText(/^Kõik /);
		await slot.locator('.sawerna-mega-panel__close').click();
		await expect(sub).toBeHidden();
		await page.mouse.move(700, 880);
		await li.locator(':scope > a').hover();
		await expect(sub, 'reopens after coming back').toBeVisible();

		// Classic, no links and no "Kõik" text (the old live setup): no footer.
		await setMeta(context, { [itemId]: { layout: '', footer_links: [], all_label: '' } });
		await page.goto('/');
		await expect(slot).toHaveCount(0);

		// Only an explicit "Kõik" text: footer with just that link.
		await setMeta(context, { [itemId]: { layout: '', footer_links: [], all_label: 'Kõik testtooted' } });
		await page.goto('/');
		await expect(slot.locator('.sawerna-mega-panel__all')).toHaveText('Kõik testtooted');
		await expect(slot.locator('.sawerna-mega-panel__quicklink')).toHaveCount(0);

		// "Peida alariba" wins.
		await setMeta(context, { [itemId]: { layout: '', footer_links: LINKS, no_footer: '1' } });
		await page.goto('/');
		await expect(slot).toHaveCount(0);
	});

	test('keyboard: Enter, ArrowDown, Escape, Tab out', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto('/');
		const trigger = page.locator(TRIGGER).first();
		const panel = page.locator('#' + (await trigger.getAttribute('aria-controls')));

		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(panel).toBeVisible();
		await page.keyboard.press('Enter');
		await expect(panel).toBeHidden();

		await page.keyboard.press('ArrowDown');
		await expect(panel).toBeVisible();
		await expect(panel.locator('a').first()).toBeFocused();

		await page.keyboard.press('Escape');
		await expect(panel).toBeHidden();
		await expect(trigger).toBeFocused();

		// Space opens; tabbing through the whole panel and out of it closes it.
		await page.keyboard.press(' ');
		await expect(panel).toBeVisible();
		const focusables = await panel.locator('a, button').count();
		for (let i = 0; i < focusables + 1; i++) await page.keyboard.press('Tab');
		await expect(panel).toBeHidden();

		// Arrow keys move along the bar.
		await trigger.focus();
		await page.keyboard.press('ArrowLeft');
		await expect(page.locator(`${BAR} > li`).first().locator(':scope > a')).toBeFocused();

		expect(errors, errors.join('\n')).toEqual([]);
	});

	// Classic dropdown HTML blocks are editor content and not covered here.
	test('bar and panel links resolve (no 404)', async ({ page, request }) => {
		await page.goto('/');
		const hrefs = await page.locator(`${BAR} > li > a[href], ${BAR} .sawerna-mega-panel a[href]`).evaluateAll((list) => [...new Set(list.map((a) => a.href))]);
		const local = hrefs.filter((h) => h.startsWith('http') && new URL(h).hostname === 'sawernau.local');
		expect(local.length).toBeGreaterThan(5);
		const bad = [];
		for (const href of local) {
			const res = await request.get(href, { maxRedirects: 5 });
			if (res.status() >= 400) bad.push(`${res.status()} ${href}`);
		}
		expect(bad, bad.join('\n')).toEqual([]);
	});

	test('classic items keep their CSS dropdown', async ({ page }) => {
		await page.goto('/');
		const classic = page.locator(`${BAR} > li:has(> .sub-menu)`).first();
		test.skip((await classic.count()) === 0, 'no classic dropdown in this menu');
		await classic.locator(':scope > a').hover();
		await expect(classic.locator(':scope > .sub-menu')).toBeVisible();
		await expect(page.locator('.sawerna-mega-panel:not([hidden])')).toHaveCount(0);
	});
});

test.describe('mobile', () => {
	test.skip(({ isMobile }) => !isMobile, 'mobile only');

	test('mobile menu still works, no panel markup, no overflow', async ({ page }) => {
		const errors = watchErrors(page);
		await page.goto('/');
		await noHorizontalOverflow(page);
		await page.locator('.sawerna-header__mobile-toggle').first().click();
		const mobile = page.locator('.sawerna-mobile-menu--main').first();
		await expect(mobile).toBeVisible();
		await expect(mobile.locator('.sawerna-mega-panel')).toHaveCount(0);
		await expect(mobile.locator('.sawerna-menu-icon')).toHaveCount(0);

		const parent = mobile.locator(':scope > li.menu-item-has-children').first();
		await parent.locator(':scope > a').click();
		await expect(parent).toHaveClass(/is-open/);
		await expect(parent.locator(':scope > .sub-menu')).toBeVisible();
		await noHorizontalOverflow(page);
		await page.waitForTimeout(600); // Accordion fade-in.
		await page.screenshot({ path: path.join(SHOTS, 'mobile-390-menu.png') });
		expect(errors, errors.join('\n')).toEqual([]);
	});
});
