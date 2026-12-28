// Security regression checks (defensive, LOCAL site only, benign inputs). Run: npx playwright test security
// Every request uses a harmless marker or a malformed (array) parameter and expects it to be escaped, rejected
// or ignored. Nothing is stored: invalid input is refused before any write, and newsletter rate limits are reset.
const { test, expect } = require('@playwright/test');
const { pages } = require('./pages');

const MARK = '"><sawerna-xss-test>\'';
const MARK_RE = /<sawerna-xss-test/i;
const AJAX = '/wp-admin/admin-ajax.php';
const PUBLIC_ACTIONS = [
	'sawerna_wishlist_toggle',
	'sawerna_newsletter_subscribe',
	'sawerna_mini_cart_update_quantity',
	'sawerna_mini_cart_remove_item',
	'sawerna_submit_claim',
	'sawerna_shop_filter_products',
	'sawerna_ajax_search',
	'tagn_submit',
];
const ADMIN_POST_ACTIONS = [
	'sawerna_newsletter_test',
	'sawerna_newsletter_resync',
	'sawerna_newsletter_export',
	'sawerna_create_html_block_from_template',
	'sawerna_slt_sync',
	'sawerna_slt_save',
	'sawerna_supplier',
];
const PROXY = 'woocommerce-analytics/v1/track';

// HTTP-level checks: run once (desktop project), not per viewport.
test.beforeEach(async ({}, testInfo) => {
	test.skip(testInfo.project.name !== 'desktop', 'HTTP-level checks run in the desktop project only');
});

// Localized object of a page (var name = {...};).
function localized(html, name) {
	const m = html.match(new RegExp(`var ${name} = (\\{.*?\\});\\s*(?:\\n|<\\/script>|\\/\\*)`, 's'));
	return m ? JSON.parse(m[1]) : null;
}

const enc = (s) => encodeURIComponent(s);

test.describe('entry points refuse requests without a nonce or login', () => {
	test('public AJAX actions without a nonce are refused (403)', async ({ request }) => {
		for (const action of PUBLIC_ACTIONS) {
			const res = await request.post(AJAX, { form: { action, term: 'x', product_id: '1' } });
			expect(res.status(), action).toBe(403);
			const body = await res.text();
			expect(body === '-1' || /"success":false/.test(body), `${action}: ${body.slice(0, 80)}`).toBeTruthy();
		}
	});

	test('admin-post handlers do nothing for visitors', async ({ request }) => {
		for (const action of ADMIN_POST_ACTIONS) {
			const res = await request.post(`/wp-admin/admin-post.php?action=${action}`, { maxRedirects: 0 });
			// No nopriv handler: core answers 400 (wp_die page); never a CSV download, a redirect or a 200 page.
			expect(res.status(), action).toBe(400);
			expect(res.headers()['content-disposition'], action).toBeUndefined();
			expect(res.headers()['content-type'] || '', action).toContain('text/html');
		}
	});

	test('test fixture cannot run when requested directly', async ({ request }) => {
		const res = await request.get('/wp-content/themes/sawerna/tests/fixtures/sawerna-test-fixture.php');
		expect((await res.text()).trim()).toBe('');
	});
});

test.describe('reflected input is escaped or ignored', () => {
	const urls = [
		`/?s=${enc(MARK)}`,
		`/?s=${enc(MARK)}&post_type=product`,
		`${pages.shop}?orderby=${enc(MARK)}&per_page=${enc(MARK)}&paged=${enc(MARK)}&interior_images=${enc(MARK)}`,
		`${pages.shop}?f_varv=${enc(MARK)}&f_brand=${enc(MARK)},x&min_price=${enc(MARK)}&max_price=${enc(MARK)}`,
		`${pages.shop}?terms[varv][]=${enc(MARK)}`,
		`${pages.product_variable}?attribute_pa_kangas=${enc(MARK)}`,
		`${pages.wishlist}?orderby=${enc(MARK)}&per_page=${enc(MARK)}`,
		`${pages.cart_empty}?sawerna-empty-cart=1&sawerna-empty-cart-nonce=${enc(MARK)}`,
		`/?author=${enc(MARK)}`,
	];
	for (const url of urls) {
		test(`marker not reflected raw: ${url.slice(0, 70)}`, async ({ request }) => {
			const res = await request.get(url);
			expect(res.status(), 'no server error').toBeLessThan(500);
			expect(await res.text()).not.toMatch(MARK_RE);
		});
	}

	test('AJAX search: marker escaped, search URL encoded', async ({ request }) => {
		const cfg = localized(await (await request.get('/')).text(), 'sawernaAjaxSearch');
		expect(cfg && cfg.nonce, 'sawernaAjaxSearch nonce').toBeTruthy();
		const res = await request.post(AJAX, { form: { action: 'sawerna_ajax_search', nonce: cfg.nonce, term: `a&b ${MARK}` } });
		expect(res.status()).toBe(200);
		const json = await res.json();
		expect(JSON.stringify(json)).not.toMatch(MARK_RE);
		// The term is a single, encoded s= value: no extra query parameters, no raw quotes.
		const url = new URL(json.data.search_url);
		expect([...url.searchParams.keys()]).toEqual(['s']);
		expect(json.data.search_url).not.toMatch(/["<>]/);
	});

	test('shop filter AJAX: marker in state/context is not reflected', async ({ request }) => {
		const cfg = localized(await (await request.get(pages.shop)).text(), 'sawernaShopFilters');
		expect(cfg && cfg.nonce, 'sawernaShopFilters nonce').toBeTruthy();
		const res = await request.post(AJAX, {
			form: {
				action: 'sawerna_shop_filter_products',
				nonce: cfg.nonce,
				'state[orderby]': MARK,
				'state[terms][varv][]': MARK,
				'context[taxonomy]': MARK,
				url: 'javascript:alert(1)',
			},
		});
		expect(res.status()).toBe(200);
		const body = await res.text();
		expect(body).not.toMatch(MARK_RE);
		expect(body).not.toContain('javascript:alert');
	});
});

test.describe('malformed (array) parameters never cause a server error', () => {
	for (const url of [
		`${pages.shop}?interior_images[]=1`,
		`${pages.shop}?f_varv[a][]=x&f_brand[]=y`,
		`${pages.shop}?min_price[]=1&orderby[]=x&per_page[]=1`,
		`${pages.product_variable}?attribute_pa_kangas[]=x`,
		`${pages.wishlist}?per_page[]=1&interior_images[]=1&paged[]=1`,
		'/?s[]=x',
	]) {
		test(`GET ${url}`, async ({ request }) => {
			const res = await request.get(url);
			expect(res.status()).toBeLessThan(500);
		});
	}

	test('mini cart AJAX rejects array keys with 404, not a fatal error', async ({ request }) => {
		const cfg = localized(await (await request.get(pages.shop)).text(), 'sawernaMiniCart');
		expect(cfg && cfg.nonce, 'sawernaMiniCart nonce').toBeTruthy();
		for (const action of ['sawerna_mini_cart_update_quantity', 'sawerna_mini_cart_remove_item']) {
			const res = await request.post(AJAX, { form: { action, nonce: cfg.nonce, 'cart_item_key[]': '1', 'quantity[]': '2' } });
			expect(res.status(), action).toBe(404);
			expect((await res.json()).success, action).toBe(false);
		}
	});

	test('claims AJAX: array email is a validation error, nothing stored', async ({ request }) => {
		const html = await (await request.get(pages.claims)).text();
		const cfg = localized(html, 'sawernaClaims');
		expect(cfg && cfg.nonce, 'sawernaClaims nonce').toBeTruthy();
		const res = await request.post(AJAX, {
			form: { action: 'sawerna_submit_claim', nonce: cfg.nonce, claim_name: 'Test', 'claim_email[]': 'a@sawerna-test.invalid', claim_message: 'x' },
		});
		expect(res.status()).toBeLessThan(500);
		expect((await res.json()).success).toBe(false);
	});

	test('newsletter AJAX: array email is refused (400), not a fatal error', async ({ request }) => {
		await request.get('/?sawerna_test=nl_cleanup'); // Resets newsletter rate limits (test fixture).
		const html = await (await request.get('/')).text();
		const nonce = (html.match(/data-sawerna-newsletter[\s\S]*?name="nonce" value="([a-f0-9]+)"/) || [])[1];
		expect(nonce, 'newsletter form nonce').toBeTruthy();
		const res = await request.post(AJAX, {
			form: {
				action: 'sawerna_newsletter_subscribe',
				nonce,
				'email[]': 'a@sawerna-test.invalid',
				started: String(Math.floor(Date.now() / 1000) - 10),
				consent: '1',
			},
		});
		expect(res.status()).toBe(400);
		expect((await res.json()).success).toBe(false);
		await request.get('/?sawerna_test=nl_cleanup');
	});
});

test.describe('hardening stays on for every URL', () => {
	test('user enumeration blocked (author archive, REST users)', async ({ request }) => {
		expect((await request.get('/?author=1', { maxRedirects: 0 })).status()).toBe(404);
		expect((await request.get('/wp-json/wp/v2/users')).status()).toBe(404);
	});

	test('analytics proxy path in the query string does not switch plugins off', async ({ request }) => {
		// The legacy speed-module MU plugin used to disable every non-WooCommerce plugin for any URL containing this path.
		expect((await request.get(`/?author=1&${PROXY}`, { maxRedirects: 0 })).status()).toBe(404);
		expect((await request.get(`/wp-json/wp/v2/users?${PROXY}`)).status()).toBe(404);
		const res = await request.get(`/?${PROXY}`);
		expect(res.headers()['x-content-type-options']).toBe('nosniff');
		expect(res.headers()['x-frame-options']).toBeTruthy();
	});
});
