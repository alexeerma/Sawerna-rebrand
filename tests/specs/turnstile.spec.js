// Cloudflare Turnstile on the footer newsletter form. Uses Cloudflare's official TEST keys (real siteverify calls):
// site 1x00000000000000000000AA passes, 3x00000000000000000000FF forces an interactive challenge;
// secret 1x0000000000000000000000000000000AA passes, 2x0000000000000000000000000000000AA fails.
// Settings come from the test fixture cookie (no DB changes). Test data uses @sawerna-test.invalid and is removed.
const { test, expect } = require('@playwright/test');

test.describe.configure({ mode: 'serial' });

const FORM = 'form.rm-footer__newsletterForm[data-sawerna-newsletter]';
const STATUS = '#rm-footer-newsletter-status';
const BOX = `${FORM} [data-sawerna-turnstile]`;
const SITE_PASS = '1x00000000000000000000AA';
const SITE_INTERACTIVE = '3x00000000000000000000FF';
const SECRET_PASS = '1x0000000000000000000000000000000AA';
const SECRET_FAIL = '2x0000000000000000000000000000000AA';
const ROBOT_MSG = 'Robotikontroll ebaõnnestus. Palun proovi uuesti.';
const UNAVAILABLE_URL = 'https://sawerna-turnstile-down.invalid/siteverify';
let n = 0;
const email = () => `ts${Date.now()}-${n++}@sawerna-test.invalid`;
const isCloudflare = (url) => url.includes('challenges.cloudflare.com');

const on = (extra = {}) => ({ turnstile_enabled: true, turnstile_site_key: SITE_PASS, turnstile_secret_key: SECRET_PASS, turnstile_failure_mode: 'open', ...extra });

async function setup(context, settings = {}) {
	const url = test.info().project.use.baseURL;
	await context.addCookies([
		{ name: 'sawerna_test_nl', value: encodeURIComponent(JSON.stringify({ provider: 'none', coupon_enabled: false, consent_mode: 'text', ...settings })), url },
	]);
}

function trackErrors(page) {
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => { if (m.type() === 'error' && !/cloudflare|turnstile|private access token|preload|status of (400|503)/i.test(m.text())) errors.push(m.text()); });
	return errors;
}

async function subscribe(page, address) {
	await page.goto('/');
	await page.locator(FORM).scrollIntoViewIfNeeded();
	await page.waitForTimeout(2200); // The handler rejects submissions faster than 2 s after render.
	await page.locator(`${FORM} input[name="email"]`).fill(address);
	const response = page.waitForResponse((r) => r.url().includes('admin-ajax.php') && r.request().method() === 'POST', { timeout: 30_000 });
	await page.locator(`${FORM} button[type="submit"]`).click();
	return response;
}

const subscriber = async (request, address) => (await request.get(`/?sawerna_test=nl_subscriber&email=${encodeURIComponent(address)}`)).json();

test.beforeAll(async ({ request }) => { await request.get('/?sawerna_test=nl_cleanup'); });
test.afterAll(async ({ request }) => { await request.get('/?sawerna_test=nl_cleanup'); });
test.beforeEach(async ({ request }) => { await request.get('/?sawerna_test=nl_cleanup'); }); // Resets rate limits.

test.describe('server + loading', () => {
	test.skip(({ isMobile }) => isMobile, 'server behaviour is viewport independent');

	test('(a) page load does not contact Cloudflare; (b) focus loads it, pass keys subscribe', async ({ page, context, request }) => {
		await setup(context, on());
		const errors = trackErrors(page);
		const cf = [];
		page.on('request', (r) => { if (isCloudflare(r.url())) cf.push(r.url()); });

		await page.goto('/');
		await page.locator(FORM).scrollIntoViewIfNeeded();
		await page.waitForTimeout(2500);
		expect(cf).toEqual([]);
		await expect(page.locator(BOX)).toHaveCount(1);

		const address = email();
		const scriptReq = page.waitForRequest((r) => r.url().includes('challenges.cloudflare.com/turnstile/v0/api.js'));
		await page.locator(`${FORM} input[name="email"]`).focus();
		expect((await scriptReq).url()).toContain('render=explicit');

		await page.locator(`${FORM} input[name="email"]`).fill(address);
		const responseP = page.waitForResponse((r) => r.url().includes('admin-ajax.php') && r.request().method() === 'POST', { timeout: 30_000 });
		await page.locator(`${FORM} button[type="submit"]`).click();
		const response = await responseP;
		expect(response.request().postData()).toMatch(/name="cf-turnstile-response"\r\n\r\n\S+/);
		expect(response.status()).toBe(200);
		await expect(page.locator(STATUS)).toHaveClass(/is-success/);
		expect((await subscriber(request, address)).count).toBe(1);
		expect(errors).toEqual([]);
	});

	test('(c) failing secret: robot-check error, nothing stored', async ({ page, context, request }) => {
		await setup(context, on({ turnstile_secret_key: SECRET_FAIL }));
		const errors = trackErrors(page);
		const address = email();
		const res = await subscribe(page, address);
		expect(res.status()).toBe(400);
		await expect(page.locator(STATUS)).toHaveText(ROBOT_MSG);
		await expect(page.locator(`${FORM} button[type="submit"]`)).toBeEnabled();
		expect((await subscriber(request, address)).count).toBe(0);
		expect(errors).toEqual([]);
	});

	test('(d) direct POST without a token while enabled: 400', async ({ page, context, request }) => {
		await setup(context, on());
		await page.goto('/');
		await page.waitForTimeout(2200);
		const fields = await page.locator(FORM).evaluate((f) => Object.fromEntries(new FormData(f)));
		const address = email();
		const res = await page.request.post('/wp-admin/admin-ajax.php', { form: { ...fields, email: address } });
		expect(res.status()).toBe(400);
		expect((await res.json()).data.message).toBe(ROBOT_MSG);
		expect((await subscriber(request, address)).count).toBe(0);
	});

	test('(e) disabled: no widget, no Cloudflare, works without a token', async ({ page, context, request }) => {
		await setup(context, on({ turnstile_enabled: false }));
		const errors = trackErrors(page);
		const cf = [];
		page.on('request', (r) => { if (isCloudflare(r.url())) cf.push(r.url()); });
		const address = email();
		const res = await subscribe(page, address);
		expect(res.status()).toBe(200);
		await expect(page.locator(BOX)).toHaveCount(0);
		expect(cf).toEqual([]);
		expect((await subscriber(request, address)).count).toBe(1);
		expect(errors).toEqual([]);
	});

	test('enabled but secret missing: protection inactive, works as before', async ({ page, context, request }) => {
		await setup(context, on({ turnstile_secret_key: '' }));
		const address = email();
		const res = await subscribe(page, address);
		expect(res.status()).toBe(200);
		await expect(page.locator(BOX)).toHaveCount(0);
		expect((await subscriber(request, address)).count).toBe(1);
	});

	test('(f) Cloudflare unreachable: fail open subscribes', async ({ page, context, request }) => {
		await setup(context, on({ turnstile_verify_url: UNAVAILABLE_URL, turnstile_failure_mode: 'open' }));
		const address = email();
		const res = await subscribe(page, address);
		expect(res.status()).toBe(200);
		await expect(page.locator(STATUS)).toHaveClass(/is-success/);
		expect((await subscriber(request, address)).count).toBe(1);
	});

	test('(f) Cloudflare unreachable: fail closed answers 503, nothing stored', async ({ page, context, request }) => {
		await setup(context, on({ turnstile_verify_url: UNAVAILABLE_URL, turnstile_failure_mode: 'closed' }));
		const address = email();
		const res = await subscribe(page, address);
		expect(res.status()).toBe(503);
		await expect(page.locator(STATUS)).toHaveClass(/is-error/);
		await expect(page.locator(STATUS)).toContainText('Robotikontrolli teenus');
		expect((await subscriber(request, address)).count).toBe(0);
	});

	test('script blocked: form still submits without a token, server rejects it (missing token = 400)', async ({ page, context, request }) => {
		await setup(context, on());
		await page.route('**/challenges.cloudflare.com/**', (route) => route.abort());
		const address = email();
		const started = Date.now();
		const res = await subscribe(page, address);
		expect(Date.now() - started).toBeLessThan(7000); // No 8 s token wait when the script fails.
		expect(res.status()).toBe(400);
		await expect(page.locator(STATUS)).toHaveText(ROBOT_MSG);
		expect((await subscriber(request, address)).count).toBe(0);
	});

	test('token is reset after a response: retry gets a fresh token', async ({ page, context }) => {
		await setup(context, on({ turnstile_secret_key: SECRET_FAIL }));
		await subscribe(page, email());
		await expect(page.locator(STATUS)).toHaveText(ROBOT_MSG);
		const second = page.waitForResponse((r) => r.url().includes('admin-ajax.php') && r.request().method() === 'POST', { timeout: 30_000 });
		await page.locator(`${FORM} button[type="submit"]`).click();
		const res = await second;
		expect(res.request().postData()).toMatch(/name="cf-turnstile-response"\r\n\r\n\S+/);
		expect(res.status()).toBe(400);
	});
});

test('layout: footer form unchanged with Turnstile idle; interactive challenge becomes visible', async ({ page, context }, info) => {
	const errors = trackErrors(page);
	const box = async () => page.locator(FORM).boundingBox();

	await setup(context, on({ turnstile_enabled: false }));
	await page.goto('/');
	await page.locator(FORM).scrollIntoViewIfNeeded();
	const before = await box();

	await context.clearCookies();
	await setup(context, on());
	await page.goto('/');
	await page.locator(FORM).scrollIntoViewIfNeeded();
	const idle = await box();
	expect([idle.width, idle.height]).toEqual([before.width, before.height]); // Container present but empty.
	await page.locator(`${FORM} input[name="email"]`).focus();
	await page.waitForFunction(() => !!window.turnstile);
	await page.waitForTimeout(3000); // Widget rendered and token issued (invisible).
	const after = await box();
	expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
	expect(after.width).toBe(before.width);
	const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
	expect(pageWidth).toBe(true);
	await page.locator('.rm-footer__newsletter').screenshot({ path: info.outputPath(`newsletter-turnstile-${info.project.name}.png`) });

	// Forced interactive challenge (site key 3x...FF): the widget is shown inside the form.
	await context.clearCookies();
	await setup(context, on({ turnstile_site_key: SITE_INTERACTIVE }));
	await page.goto('/');
	await page.locator(FORM).scrollIntoViewIfNeeded();
	await page.locator(`${FORM} input[name="email"]`).focus();
	await expect(page.locator(`${BOX}.is-interactive`)).toHaveCount(1, { timeout: 20_000 });
	await page.waitForTimeout(4000);
	await page.locator('.rm-footer__newsletter').screenshot({ path: info.outputPath(`newsletter-turnstile-challenge-${info.project.name}.png`) });
	const challenge = await page.locator(BOX).boundingBox();
	const form = await box();
	expect(challenge.x + challenge.width).toBeLessThanOrEqual(form.x + form.width + 1);
	expect(errors).toEqual([]);
});
