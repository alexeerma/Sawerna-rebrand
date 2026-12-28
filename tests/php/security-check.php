<?php
/**
 * Security regression checks for admin-side handlers and sanitizers (no browser, no admin session).
 *
 * Run from the WordPress root (LOCAL site only):
 *   wp eval-file wp-content/themes/sawerna/tests/php/security-check.php
 *
 * Every check runs as a chosen current user via wp_set_current_user(); nothing is saved: products are
 * in-memory objects that are never save()d, and the one menu-item check uses a post ID that does not exist
 * and is cleaned up. Exit code 1 when a check fails.
 *
 * @package Sawerna
 */

// phpcs:disable WordPress.Security.NonceVerification, WordPress.PHP.DevelopmentFunctions, WordPress.WP.GlobalVariablesOverride

if ( ! defined( 'ABSPATH' ) || ! defined( 'WP_CLI' ) || 'local' !== wp_get_environment_type() ) {
	exit( 'Run with wp eval-file on the local site.' );
}

// wp eval-file runs this file inside a function: keep the counters in $GLOBALS explicitly.
$GLOBALS['sawerna_sec_failures'] = 0;
$GLOBALS['sawerna_sec_passes']   = 0;

/**
 * Record one check.
 *
 * @param string $label Check name.
 * @param bool   $ok    Passed.
 * @param string $info  Extra info on failure.
 */
function sawerna_sec_check( string $label, bool $ok, string $info = '' ): void {
	global $sawerna_sec_failures, $sawerna_sec_passes;
	if ( $ok ) {
		++$sawerna_sec_passes;
		echo "PASS  {$label}\n";
		return;
	}
	++$sawerna_sec_failures;
	echo "FAIL  {$label}" . ( '' !== $info ? " ({$info})" : '' ) . "\n";
}

/**
 * Run a handler that should stop (wp_die / check_admin_referer); returns 'died', 'returned' or 'redirect'.
 *
 * @param callable $handler Handler.
 * @return string
 */
function sawerna_sec_run( callable $handler ): string {
	$thrower = static function () {
		return static function ( $message ) {
			throw new RuntimeException( 'wp_die: ' . ( is_string( $message ) ? wp_strip_all_tags( $message ) : 'non-string' ) );
		};
	};
	$redirect = static function ( $location ) {
		throw new LogicException( 'redirect: ' . $location );
	};
	add_filter( 'wp_die_handler', $thrower, PHP_INT_MAX );
	add_filter( 'wp_die_ajax_handler', $thrower, PHP_INT_MAX );
	add_filter( 'wp_redirect', $redirect, PHP_INT_MAX );
	ob_start();
	try {
		$handler();
		$result = 'returned';
	} catch ( RuntimeException $e ) {
		$result = 'died';
	} catch ( LogicException $e ) {
		$result = 'redirect';
	} finally {
		ob_end_clean();
		remove_filter( 'wp_die_handler', $thrower, PHP_INT_MAX );
		remove_filter( 'wp_die_ajax_handler', $thrower, PHP_INT_MAX );
		remove_filter( 'wp_redirect', $redirect, PHP_INT_MAX );
	}
	return $result;
}

$sawerna_sec_admin = get_users(
	array(
		'role'   => 'administrator',
		'number' => 1,
		'fields' => 'ID',
	)
);
$sawerna_sec_admin = $sawerna_sec_admin ? (int) $sawerna_sec_admin[0] : 0;
$sawerna_sec_post  = $_POST;
$sawerna_sec_req   = $_REQUEST;

/*
 * 1. admin-post handlers: visitors and admins without a nonce are stopped before any work.
 */
$sawerna_sec_handlers = array(
	'sawerna_newsletter_handle_test'           => 'sawerna_newsletter_handle_test',
	'sawerna_newsletter_handle_resync'         => 'sawerna_newsletter_handle_resync',
	'sawerna_newsletter_handle_export'         => 'sawerna_newsletter_handle_export',
	'sawerna_create_html_block_from_template'  => 'sawerna_create_html_block_from_template',
);
foreach ( array( 'newsletter-admin.php', 'html-block-admin.php' ) as $sawerna_sec_file ) {
	if ( defined( 'SAWERNA_CORE_PLUGIN_DIR' ) && file_exists( SAWERNA_CORE_PLUGIN_DIR . 'includes/' . $sawerna_sec_file ) ) {
		require_once SAWERNA_CORE_PLUGIN_DIR . 'includes/' . $sawerna_sec_file;
	}
}
foreach ( $sawerna_sec_handlers as $sawerna_sec_name => $sawerna_sec_cb ) {
	if ( ! function_exists( $sawerna_sec_cb ) ) {
		sawerna_sec_check( "{$sawerna_sec_name} exists", false, 'function missing' );
		continue;
	}
	$_POST    = array( 'template' => 'x', 'editor' => 'block' );
	$_REQUEST = $_POST;
	wp_set_current_user( 0 );
	sawerna_sec_check( "{$sawerna_sec_name}: visitor is stopped", 'died' === sawerna_sec_run( $sawerna_sec_cb ) );
	if ( $sawerna_sec_admin ) {
		wp_set_current_user( $sawerna_sec_admin );
		sawerna_sec_check( "{$sawerna_sec_name}: admin without nonce is stopped", 'died' === sawerna_sec_run( $sawerna_sec_cb ) );
	}
}

/*
 * 2. Mega menu item fields: nothing is saved without edit_theme_options + a valid nonce.
 */
if ( function_exists( 'sawerna_mega_menu_save_item' ) ) {
	$sawerna_sec_item = 2147483000; // Not a real menu item.
	$_POST            = array(
		'sawerna_mega_menu_nonce' => 'invalid',
		'sawerna-menu'            => array(
			$sawerna_sec_item => array(
				'present'   => '1',
				'all_label' => 'pwned',
			),
		),
	);
	wp_set_current_user( 0 );
	sawerna_mega_menu_save_item( 0, $sawerna_sec_item, array() );
	sawerna_sec_check( 'mega menu: visitor cannot save item fields', '' === (string) get_post_meta( $sawerna_sec_item, '_sawerna_menu_all_label', true ) );
	if ( $sawerna_sec_admin ) {
		wp_set_current_user( $sawerna_sec_admin );
		sawerna_mega_menu_save_item( 0, $sawerna_sec_item, array() );
		sawerna_sec_check( 'mega menu: admin with a bad nonce cannot save', '' === (string) get_post_meta( $sawerna_sec_item, '_sawerna_menu_all_label', true ) );
	}
	delete_post_meta( $sawerna_sec_item, '_sawerna_menu_all_label' );
}

/*
 * 3. Footer links: only http(s)/mailto/tel URLs, plain-text labels.
 */
if ( function_exists( 'sawerna_mega_menu_sanitize_footer_links' ) ) {
	$sawerna_sec_links = sawerna_mega_menu_sanitize_footer_links(
		array(
			array( 'label' => 'JS', 'url' => 'javascript:alert(1)' ),
			array( 'label' => 'Data', 'url' => 'data:text/html,<script>alert(1)</script>' ),
			array( 'label' => '<b onmouseover=x>Ok</b>"', 'url' => 'https://example.com/?a="><x>' ),
		)
	);
	sawerna_sec_check( 'footer links: javascript:/data: URLs dropped', 1 === count( $sawerna_sec_links ) );
	sawerna_sec_check( 'footer links: label is plain text', isset( $sawerna_sec_links[0] ) && false === strpos( $sawerna_sec_links[0]['label'], '<' ) );
	sawerna_sec_check( 'footer links: URL has no raw quote or angle bracket', isset( $sawerna_sec_links[0] ) && ! preg_match( '/["<>]/', $sawerna_sec_links[0]['url'] ) );
}

/*
 * 4. Product page settings ("Tooteleht"): texts are plain text, colours are hex, capability is manage_woocommerce.
 */
if ( function_exists( 'sawerna_product_page_sanitize_options' ) ) {
	$sawerna_sec_opts = sawerna_product_page_sanitize_options(
		array(
			'contact_heading'  => '"><script>alert(1)</script>Heading',
			'contact_text'     => "<img src=x onerror=alert(1)>Line\nTwo",
			'sale_badge_bg'    => 'red;background:url(javascript:alert(1))',
			'contact_source'   => '../../etc',
			'row_titles'       => array( 'pa_x"><script>' => '<b>t</b>' ),
		)
	);
	sawerna_sec_check( 'product page settings: text stripped of markup', false === strpos( $sawerna_sec_opts['contact_heading'] . $sawerna_sec_opts['contact_text'], '<' ) );
	sawerna_sec_check( 'product page settings: colour falls back to a hex value', (bool) preg_match( '/^#[0-9a-f]{3,6}$/', $sawerna_sec_opts['sale_badge_bg'] ) );
	sawerna_sec_check( 'product page settings: contact source allow-listed', 'support' === $sawerna_sec_opts['contact_source'] );
	sawerna_sec_check( 'product page settings: unknown row title keys dropped', empty( $sawerna_sec_opts['row_titles'] ) );
	sawerna_sec_check( 'product page settings: save capability is manage_woocommerce', 'manage_woocommerce' === apply_filters( 'option_page_capability_sawerna_product_page', 'manage_options' ) );
}

/*
 * 5. Card fields (sw_card_name / sw_card_extra): nonce required, saved as plain text. In-memory product only.
 */
$sawerna_sec_ids = function_exists( 'wc_get_products' ) ? wc_get_products( array( 'type' => 'simple', 'status' => 'publish', 'limit' => 1, 'return' => 'ids' ) ) : array();
if ( function_exists( 'sawerna_card_admin_save' ) && $sawerna_sec_ids && $sawerna_sec_admin ) {
	wp_set_current_user( $sawerna_sec_admin );
	$sawerna_sec_product = wc_get_product( (int) $sawerna_sec_ids[0] ); // Changed in memory only, never saved.
	$sawerna_sec_before  = (string) $sawerna_sec_product->get_meta( 'sw_card_name' );
	$_POST               = array( 'sw_card_name' => '<script>alert(1)</script>Name' );
	sawerna_card_admin_save( $sawerna_sec_product );
	sawerna_sec_check( 'card fields: not saved without the nonce', $sawerna_sec_before === (string) $sawerna_sec_product->get_meta( 'sw_card_name' ) );
	$_POST = array(
		'sawerna_card_fields_nonce' => wp_create_nonce( 'sawerna_card_fields' ),
		'sw_card_name'              => '<script>alert(1)</script>Name',
		'sw_card_extra'             => '<img src=x onerror=alert(1)>100 × 50',
	);
	sawerna_card_admin_save( $sawerna_sec_product );
	sawerna_sec_check( 'card fields: saved with the nonce, as plain text', 'Name' === $sawerna_sec_product->get_meta( 'sw_card_name' ) && false === strpos( (string) $sawerna_sec_product->get_meta( 'sw_card_extra' ), '<' ) );
}

/*
 * 6. Product page design fields (colour label, gallery note): visitors cannot write. In-memory product only.
 */
if ( function_exists( 'sawerna_product_page_design_save_product' ) && $sawerna_sec_ids ) {
	wp_set_current_user( 0 );
	$sawerna_sec_product = wc_get_product( (int) $sawerna_sec_ids[0] ); // Changed in memory only, never saved.
	$sawerna_sec_before  = (string) $sawerna_sec_product->get_meta( '_sawerna_gallery_note' );
	$_POST               = array( '_sawerna_gallery_note' => 'pwned', '_sawerna_color_label' => 'pwned' );
	sawerna_product_page_design_save_product( $sawerna_sec_product );
	sawerna_sec_check( 'product design fields: visitor cannot save', $sawerna_sec_before === (string) $sawerna_sec_product->get_meta( '_sawerna_gallery_note' ) );
}

/*
 * 7. Mini cart option text (THWEPO values): markup stripped before esc_html().
 */
if ( function_exists( 'sawerna_mini_cart_b_plain' ) ) {
	sawerna_sec_check( 'mini cart option text: markup stripped', false === strpos( sawerna_mini_cart_b_plain( array( '<script>x</script>A', '<b>B</b>' ) ), '<script' ) );
}

/*
 * 8. Taganemisnupp: translations are not requested before init (WP 6.7 notice).
 */
sawerna_sec_check( 'taganemisnupp: integration created at init, not plugins_loaded', false !== has_action( 'init', array( 'Tagn_Integration', 'instance' ) ) );

$_POST    = $sawerna_sec_post;
$_REQUEST = $sawerna_sec_req;
wp_set_current_user( 0 );

echo "\n" . (int) $GLOBALS['sawerna_sec_passes'] . ' passed, ' . (int) $GLOBALS['sawerna_sec_failures'] . " failed\n";
if ( $GLOBALS['sawerna_sec_failures'] > 0 ) {
	exit( 1 );
}
