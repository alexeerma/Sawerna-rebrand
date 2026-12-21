// Mini cart drawer: redesigned version ("Lehe valikud → Pood → Uus ostukorvi kujundus") and the original behind the toggle.
// Viewports: 1440 and 768 run in the desktop project, 390 in the mobile project (touch).
// The toggle is forced per request with the fixture cookie sawerna_test_minicart=new|old (no DB writes).
// Run: cd tests && npx playwright test mini-cart.spec.js   (SHOTS_DIR=/path saves screenshots)
const { test, expect } = require('@playwright/test');
const path = require('path');
const { watchErrors } = require('./helpers');

const ASPEN = '/product/nurgadiivan-aspen-oe/';
const PILLOW = '/product/padi-aloe-vera-50x60-cm/';
const BUY = '.sawerna-single-product__purchase .single_add_to_cart_button';
const SHOTS = process.env.SHOTS_DIR || '';

const SIZES = [
	{ name: '1440', project: 'desktop', viewport: { width: 1440, height: 900 } },
	{ name: '768', project: 'desktop', viewport: { width: 768, height: 1024 } },
	{ name: '390', project: 'mobile', viewport: { width: 390, height: 844 } },
];

const money = (text) => parseFloat(String(text).replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
const normalize = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const TITLE = '#sawerna-mini-cart-title';
// The heading holds "Ostukorv (n)" and "Lisatud ostukorvi"; CSS shows one of them, so compare the rendered text.
const expectTitle = (page, text) => expect(page.locator(TITLE)).toHaveText(text, { useInnerText: true });

async function useDesign(context, baseURL, value) {
	await context.addCookies([{ name: 'sawerna_test_minicart', value, url: baseURL }]);
}

async function shot(page, name, size) {
	if (SHOTS) {
		await page.waitForTimeout(350);
		await page.screenshot({ path: path.join(SHOTS, `spec-${name}-${size}.png`) });
	}
}

async function addFromProductPage(page) {
	const response = page.waitForResponse((r) => r.url().includes('wc-ajax=add_to_cart'));
	await page.locator(BUY).click();
	expect((await response).status()).toBe(200);
}

async function cartAction(page, locator) {
	const response = page.waitForResponse((r) => r.url().includes('admin-ajax.php') && r.request().method() === 'POST');
	await locator.click();
	expect((await response).status()).toBe(200);
	await expect(page.locator('[data-mini-cart-item].is-updating')).toHaveCount(0);
}

async function expectNoHorizontalOverflow(page) {
	const overflow = await page.evaluate(() => {
		const panel = document.getElementById('sawerna-mini-cart');
		return {
			doc: document.documentElement.scrollWidth - window.innerWidth,
			panel: panel ? panel.scrollWidth - panel.clientWidth : 0,
		};
	});
	expect(overflow.doc).toBeLessThanOrEqual(0);
	expect(overflow.panel).toBeLessThanOrEqual(0);
}

async function focusInsidePanel(page) {
	return page.evaluate(() => {
		const panel = document.getElementById('sawerna-mini-cart');
		return !!panel && panel.contains(document.activeElement);
	});
}

for (const size of SIZES) {
	test.describe(`mini cart ${size.name}`, () => {
		test.use({ viewport: size.viewport });

		test.beforeEach(async ({}, testInfo) => {
			test.skip(testInfo.project.name !== size.project, `${size.name} runs in the ${size.project} project`);
		});

		test('new design: lines, quantity, remove, empty state, keyboard', async ({ page, context, baseURL }) => {
			test.setTimeout(120_000);
			const errors = watchErrors(page);
			await useDesign(context, baseURL, 'new');

			// 1. Aspen OE: choose the corner on the product page and add.
			await page.goto(ASPEN, { waitUntil: 'load' });
			await page.waitForFunction(() => window.SawernaProductSelection);
			await expect(page.locator('link#sawerna-mini-cart-b-css')).toHaveCount(1);
			const corner = page.locator('[data-selector-row][data-attribute-key="pa_nurgapoolsus"]');
			if (!(await corner.evaluate((el) => el.classList.contains('is-open')))) {
				await corner.locator('[data-selector-toggle]').click();
			}
			await corner.locator('[data-selector-option]:not([disabled])').first().click();
			await expect(page.locator(BUY)).toHaveText('Lisa ostukorvi');

			const chosen = await page.evaluate(() => {
				const state = window.SawernaProductSelection.getState();
				const form = document.querySelector('form.variations_form');
				const list = JSON.parse(form.getAttribute('data-product_variations') || '[]');
				const variation = list.find((v) => v.variation_id === state.variationId) || {};
				const values = [];
				form.querySelectorAll('select[name^="attribute_"]').forEach((select) => {
					const option = select.options[select.selectedIndex];
					if (option && option.value) {
						values.push(option.text.trim());
					}
				});
				return { thumb: variation.image ? variation.image.thumb_src : '', values };
			});
			const parentName = normalize(await page.locator('h1').first().textContent());
			expect(chosen.values.length).toBeGreaterThan(1);

			await addFromProductPage(page);
			const root = page.locator('.sawerna-mini-cart-b');
			const panel = page.locator('#sawerna-mini-cart');
			await expect(panel).toBeVisible();
			await expect(root).toHaveClass(/is-open/);
			await expect(root).toHaveClass(/is-added/);
			await expectTitle(page, 'Lisatud ostukorvi');
			await expect(page.locator('.sawerna-mini-cart__panel')).toHaveCount(0);

			const lines = panel.locator('[data-mini-cart-item]');
			await expect(lines).toHaveCount(1);
			const aspen = lines.first();
			// Parent full name, options on their own line (not glued into the name), the variation's own image.
			expect(normalize(await aspen.locator('.sawerna-mini-cart-b__name').textContent())).toBe(parentName);
			for (const value of chosen.values) {
				expect(parentName).not.toContain(value);
				await expect(aspen.locator('.sawerna-mini-cart-b__option').filter({ hasText: value })).toHaveCount(1);
			}
			expect(chosen.thumb).not.toBe('');
			expect(await aspen.locator('.sawerna-mini-cart-b__media img').getAttribute('src')).toBe(chosen.thumb);
			await expect(aspen.locator('.sawerna-mini-cart-b__availability')).toHaveText(/\S/);
			await expect(aspen.locator('.sawerna-mini-cart-b__qty-value')).toHaveText('1');
			await expectNoHorizontalOverflow(page);
			await shot(page, 'added-aspen', size.name);

			// Escape closes and returns focus to the add-to-cart button.
			await page.keyboard.press('Escape');
			await expect(root).toBeHidden();
			expect(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('single_add_to_cart_button'))).toBe(true);
			expect(await page.evaluate(() => document.body.classList.contains('sawerna-mini-cart-open'))).toBe(false);

			// 2. Simple product.
			await page.goto(PILLOW, { waitUntil: 'load' });
			const pillowName = normalize(await page.locator('h1').first().textContent());
			await addFromProductPage(page);
			await expect(panel).toBeVisible();
			await expectTitle(page, 'Lisatud ostukorvi');
			await expect(lines).toHaveCount(2);
			expect(await page.evaluate(() => document.body.classList.contains('sawerna-mini-cart-open'))).toBe(true);
			const pillow = lines.filter({ hasText: pillowName });
			await expect(pillow).toHaveCount(1);
			await expect(pillow.locator('.sawerna-mini-cart-b__options')).toHaveCount(0); // No options on a simple product.
			await expect(panel.locator('.sawerna-mini-cart-b__sum--subtotal')).toBeVisible();
			await expect(panel.locator('.sawerna-mini-cart-b__sum--total')).toBeVisible();
			await expect(panel.locator('a.sawerna-mini-cart-b__button--primary')).toHaveAttribute('href', /\/checkout\/?$/);
			await expect(panel.locator('a.sawerna-mini-cart-b__button--outline')).toHaveAttribute('href', /\/cart\/?$/);
			await expectNoHorizontalOverflow(page);
			await shot(page, 'two-lines', size.name);

			// Focus trap: Tab and Shift+Tab stay inside the dialog.
			await panel.focus();
			for (let i = 0; i < 24; i++) {
				await page.keyboard.press('Tab');
				expect(await focusInsidePanel(page)).toBe(true);
			}
			for (let i = 0; i < 6; i++) {
				await page.keyboard.press('Shift+Tab');
				expect(await focusInsidePanel(page)).toBe(true);
			}

			// 3. Quantity +: totals follow, title switches back to the count, focus stays on the button.
			const subtotalBefore = money(await panel.locator('.sawerna-mini-cart-b__sum--subtotal .sawerna-mini-cart-b__sum-value').textContent());
			const pillowPrice = money(await pillow.locator('.sawerna-mini-cart-b__price').textContent());
			await pillow.locator('[data-mini-cart-increase]').focus();
			await cartAction(page, pillow.locator('[data-mini-cart-increase]'));
			await expect(pillow.locator('.sawerna-mini-cart-b__qty-value')).toHaveText('2');
			await expectTitle(page, 'Ostukorv (3)');
			await expect(root).not.toHaveClass(/is-added/);
			expect(money(await pillow.locator('.sawerna-mini-cart-b__price').textContent())).toBeCloseTo(pillowPrice * 2, 2);
			expect(money(await panel.locator('.sawerna-mini-cart-b__sum--subtotal .sawerna-mini-cart-b__sum-value').textContent())).toBeCloseTo(subtotalBefore + pillowPrice, 2);
			expect(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-mini-cart-increase'))).toBe(true);
			await expect(page.locator('[data-mini-cart-trigger] .sawerna-header__cart-count').first()).toHaveText('3');

			// 4. Remove Aspen.
			await cartAction(page, panel.locator('[data-mini-cart-item]').filter({ hasText: parentName }).locator('[data-mini-cart-remove]'));
			await expect(lines).toHaveCount(1);
			await expectTitle(page, 'Ostukorv (2)');
			expect(await focusInsidePanel(page)).toBe(true);

			// 5. "−" to 1, then "−" on 1 removes the line (prototype) and shows the empty state.
			await cartAction(page, pillow.locator('[data-mini-cart-decrease]'));
			await expect(pillow.locator('.sawerna-mini-cart-b__qty-value')).toHaveText('1');
			await cartAction(page, pillow.locator('[data-mini-cart-decrease]'));
			await expect(lines).toHaveCount(0);
			const empty = panel.locator('.sawerna-mini-cart-b__empty');
			await expect(empty).toBeVisible();
			await expect(empty).toContainText('Sinu ostukorv on tühi.');
			await expect(empty.locator('a')).toHaveText('Avasta valikut');
			await expectTitle(page, 'Ostukorv');
			await expectNoHorizontalOverflow(page);
			await shot(page, 'empty', size.name);

			// 6. Close (overlay where it is visible, else the close button); focus goes back outside.
			if (size.viewport.width > 510) {
				await page.mouse.click(10, size.viewport.height / 2);
			} else {
				await panel.locator('[data-mini-cart-close].sawerna-mini-cart-b__close').click();
			}
			await expect(root).toBeHidden();
			expect(await focusInsidePanel(page)).toBe(false);
			expect(errors).toEqual([]);
		});

		test('header trigger opens the drawer, overlay / close return focus, no-JS link to cart', async ({ page, context, baseURL, browser }) => {
			const errors = watchErrors(page);
			await useDesign(context, baseURL, 'new');
			await page.goto('/', { waitUntil: 'load' });
			const trigger = page.locator('[data-mini-cart-trigger]:visible').first();
			await expect(trigger).toHaveAttribute('href', /\/cart\/?$/);
			await trigger.click();
			const root = page.locator('.sawerna-mini-cart-b');
			await expect(page.locator('#sawerna-mini-cart')).toBeVisible();
			await expect(root).not.toHaveClass(/is-added/);
			await expect(trigger).toHaveAttribute('aria-expanded', 'true');
			await expect(page.locator('.sawerna-mini-cart-b__empty')).toBeVisible();
			await expectNoHorizontalOverflow(page);

			if (size.viewport.width > 510) {
				await page.mouse.click(10, size.viewport.height / 2);
			} else {
				await page.locator('.sawerna-mini-cart-b__close').click();
			}
			await expect(root).toBeHidden();
			await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			expect(await trigger.evaluate((el) => el === document.activeElement)).toBe(true);
			expect(errors).toEqual([]);

			// Without JavaScript the trigger is a plain link to the cart page and the drawer stays hidden.
			const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: size.viewport, ignoreHTTPSErrors: true, baseURL });
			const plain = await noJs.newPage();
			await plain.goto('/', { waitUntil: 'load' });
			await expect(plain.locator('.sawerna-mini-cart-b')).toBeHidden();
			const link = plain.locator('[data-mini-cart-trigger]:visible').first();
			await expect(link).toHaveAttribute('href', /\/cart\/?$/);
			await noJs.close();
		});

		test('toggle off renders the original drawer', async ({ page, context, baseURL }) => {
			const errors = watchErrors(page);
			await useDesign(context, baseURL, 'old');
			await page.goto(PILLOW, { waitUntil: 'load' });
			await expect(page.locator('link#sawerna-mini-cart-b-css')).toHaveCount(0);
			await expect(page.locator('.sawerna-mini-cart-b')).toHaveCount(0);
			await addFromProductPage(page);

			const panel = page.locator('.sawerna-mini-cart__panel');
			await expect(panel).toBeVisible();
			await expect(page.locator('.sawerna-mini-cart__title-count')).toHaveText('(1 toode)');
			const row = panel.locator('.sawerna-mini-cart__item');
			await expect(row).toHaveCount(1);
			await expect(panel.locator('.sawerna-mini-cart__subtotal-label')).toHaveText('Vahesumma:');
			await expect(panel.locator('.sawerna-mini-cart__button--primary')).toHaveText('Vormista tellimus');
			await expectNoHorizontalOverflow(page);
			await shot(page, 'old', size.name);

			// Fragments keep the original markup.
			await cartAction(page, row.locator('[data-mini-cart-increase]'));
			await expect(row.locator('.sawerna-mini-cart__quantity-value')).toHaveText('2');
			await expect(page.locator('.sawerna-mini-cart__title-count')).toHaveText('(2 toodet)');
			await expect(page.locator('.sawerna-mini-cart-b__inner')).toHaveCount(0);

			// Original "−" stops at 1; remove empties the cart.
			await cartAction(page, row.locator('[data-mini-cart-decrease]'));
			await expect(row.locator('.sawerna-mini-cart__quantity-value')).toHaveText('1');
			await cartAction(page, row.locator('[data-mini-cart-remove]'));
			await expect(page.locator('.sawerna-mini-cart__empty-message')).toBeVisible();

			await page.keyboard.press('Escape');
			await expect(page.locator('.sawerna-mini-cart')).toBeHidden();
			expect(errors).toEqual([]);
		});
	});
}
