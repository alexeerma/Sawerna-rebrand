<?php
/**
 * Plugin Name: Sawerna test fixture (TESTS ONLY)
 * Description: Copied into mu-plugins by Playwright global setup and removed in teardown.
 *              Never deploy. Only active on *.local hosts with WP_DEBUG on.
 *
 * Endpoints (?sawerna_test=...):
 *   shortcode  Render [sawerna_products] inside a theme page. Params: layout, category, limit, menu_cat (slug).
 *              Response header X-Sawerna-Cache: HIT|MISS tells whether the output came from the cache.
 *   flush      Invalidate the shortcode cache.
 *   widgets    JSON list of registered Elementor widget names.
 *   widget     Render one Sawerna Elementor widget with its default settings. Param: type.
 *   blocks     Render serialized block markup server-side. Param: markup.
 *   templates  JSON: every "Loo mallist" template with both variants rendered. Param: image (attachment ID).
 * Cookie sawerna_menu_meta=<JSON> overrides mega menu item fields (see below).
 * Cookie sawerna_layout_preview=<layout> switches every menu products block to that layout + category="menu".
 *
 * @package Sawerna
 */

// phpcs:disable WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Never run when the file is requested directly.
}

/*
 * Production guard. The Host header is client-controlled, so it is not enough on its own: the site's own
 * home URL must be a *.local host and the environment type must be "local" (Local sets WP_ENVIRONMENT_TYPE).
 */
$sawerna_test_host = isset( $_SERVER['HTTP_HOST'] ) ? (string) $_SERVER['HTTP_HOST'] : '';
$sawerna_test_home = (string) parse_url( (string) get_option( 'home' ), PHP_URL_HOST ); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- mu-plugins load before wp_parse_url() is guaranteed.
if (
	! defined( 'WP_DEBUG' ) || ! WP_DEBUG
	|| ! function_exists( 'wp_get_environment_type' ) || 'local' !== wp_get_environment_type()
	|| ! preg_match( '/\.local$/', $sawerna_test_home )
	|| ! preg_match( '/\.local$/', $sawerna_test_host )
) {
	return;
}

if ( ! empty( $_COOKIE['sawerna_layout_preview'] ) ) {
	add_filter( 'sawerna_shortcode_cache_enabled', '__return_false' );
	add_filter(
		'shortcode_atts_sawerna_products',
		function ( $out ) {
			$out['layout']   = sanitize_key( wp_unslash( $_COOKIE['sawerna_layout_preview'] ) );
			$out['category'] = 'menu';
			$out['limit']    = 4;
			return $out;
		}
	);
}


/*
 * Newsletter test support. Cookies come from the Playwright browser, so they also apply to its AJAX requests.
 * sawerna_test_nl     JSON settings merged over saved newsletter settings (plus "api_key", "webhook_secret",
 *                     "turnstile_secret_key", "turnstile_verify_url").
 * sawerna_mock_http   HTTP status to return for every outgoing request; requests are logged instead of sent.
 */
if ( ! empty( $_COOKIE['sawerna_test_nl'] ) ) {
	// Process sync + coupon inline so tests can read _sync_status right after the AJAX response.
	add_filter( 'sawerna_newsletter_process_async', '__return_false' );
	$sawerna_test_nl = json_decode( wp_unslash( $_COOKIE['sawerna_test_nl'] ), true );
	if ( is_array( $sawerna_test_nl ) ) {
		$secrets = array(
			'api_key'              => 'sawerna_newsletter_api_key',
			'webhook_secret'       => 'sawerna_newsletter_webhook_secret',
			'turnstile_secret_key' => 'sawerna_turnstile_secret_key',
		);
		// "turnstile_verify_url": point Turnstile siteverify elsewhere (an unreachable host simulates an outage).
		if ( isset( $sawerna_test_nl['turnstile_verify_url'] ) ) {
			$sawerna_test_verify_url = (string) $sawerna_test_nl['turnstile_verify_url'];
			add_filter( 'sawerna_turnstile_verify_url', fn() => $sawerna_test_verify_url );
			unset( $sawerna_test_nl['turnstile_verify_url'] );
		}
		foreach ( $secrets as $key => $option ) {
			if ( isset( $sawerna_test_nl[ $key ] ) ) {
				$value = (string) $sawerna_test_nl[ $key ];
				add_filter( "pre_option_{$option}", fn() => $value );
				unset( $sawerna_test_nl[ $key ] );
			}
		}
		add_filter(
			'option_sawerna_newsletter_settings',
			fn( $saved ) => array_merge( is_array( $saved ) ? $saved : array(), $sawerna_test_nl )
		);
		add_filter( 'default_option_sawerna_newsletter_settings', fn() => $sawerna_test_nl );
	}
}
if ( ! empty( $_COOKIE['sawerna_mock_http'] ) ) {
	$sawerna_mock_status = absint( $_COOKIE['sawerna_mock_http'] );
	add_filter(
		'pre_http_request',
		function ( $pre, $args, $url ) use ( $sawerna_mock_status ) {
			if ( false !== strpos( (string) $url, 'wp-cron.php' ) ) {
				return $pre; // WordPress' own background cron ping: not part of the test.
			}
			$log   = get_transient( 'sawerna_test_http_log' );
			$log   = is_array( $log ) ? $log : array();
			$log[] = array(
				'url'     => $url,
				'method'  => $args['method'] ?? 'GET',
				'headers' => $args['headers'] ?? array(),
				'body'    => $args['body'] ?? '',
			);
			set_transient( 'sawerna_test_http_log', $log, HOUR_IN_SECONDS );
			return array(
				'headers'  => array(),
				'body'     => '{}',
				'response' => array( 'code' => $sawerna_mock_status, 'message' => 'mock' ),
				'cookies'  => array(),
				'filename' => null,
			);
		},
		1,
		3
	);
}

// Cookie sawerna_test_minicart=old|new: force the mini cart design toggle (mini_cart_design) for this request, no DB write.
if ( ! empty( $_COOKIE['sawerna_test_minicart'] ) ) {
	$sawerna_test_minicart = 'old' !== sanitize_key( wp_unslash( $_COOKIE['sawerna_test_minicart'] ) );
	add_filter(
		'sawerna_shop_page_feature_enabled',
		function ( $enabled, $feature ) use ( $sawerna_test_minicart ) {
			return 'mini_cart_design' === $feature ? $sawerna_test_minicart : $enabled;
		},
		10,
		2
	);
}

// Cookie sawerna_menu_preview=<url-encoded block markup>: every HTML block renders this markup instead (menu screenshots).
if ( ! empty( $_COOKIE['sawerna_menu_preview'] ) ) {
	$sawerna_preview_markup = (string) wp_unslash( $_COOKIE['sawerna_menu_preview'] );
	add_filter( 'sawerna_shortcode_cache_enabled', '__return_false' );
	add_filter( 'sawerna_html_block_content', fn() => do_shortcode( do_blocks( $sawerna_preview_markup ) ) );
}

// Cookie sawerna_menu_meta=<JSON {"<menu item id>": {"<field>": "<value>"}}>: overrides mega menu item
// fields (sawerna_mega_menu_meta_keys(), e.g. layout, no_footer, all_label, footer_links = array of
// {label, url, icon}) for this request only.
if ( ! empty( $_COOKIE['sawerna_menu_meta'] ) ) {
	$sawerna_menu_meta = json_decode( (string) wp_unslash( $_COOKIE['sawerna_menu_meta'] ), true );
	if ( is_array( $sawerna_menu_meta ) ) {
		add_filter( 'sawerna_shortcode_cache_enabled', '__return_false' );
		add_filter(
			'get_post_metadata',
			function ( $value, $object_id, $meta_key, $single ) use ( $sawerna_menu_meta ) {
				if ( ! isset( $sawerna_menu_meta[ $object_id ] ) || 0 !== strpos( (string) $meta_key, '_sawerna_menu_' ) ) {
					return $value;
				}
				$field = substr( $meta_key, strlen( '_sawerna_menu_' ) );
				if ( ! array_key_exists( $field, $sawerna_menu_meta[ $object_id ] ) ) {
					return $value;
				}
				$override = $sawerna_menu_meta[ $object_id ][ $field ];
				$override = is_array( $override ) ? $override : (string) $override; // footer_links is an array.
				return array( $override ); // get_metadata() returns [0] when $single.
			},
			10,
			4
		);
	}
}

add_action(
	'template_redirect',
	function () {
		if ( empty( $_GET['sawerna_test'] ) ) {
			return;
		}
		$action = sanitize_key( wp_unslash( $_GET['sawerna_test'] ) );
		nocache_headers();

		if ( 'blocks' === $action ) {
			// Render serialized block markup server-side (front-end context, no menu context).
			header( 'Content-Type: text/html; charset=utf-8' );
			echo do_shortcode( do_blocks( (string) wp_unslash( $_GET['markup'] ?? '' ) ) ); // Same order as the_content. // phpcs:ignore WordPress.Security.EscapeOutput
			exit;
		}

		if ( 'http_log' === $action ) {
			$log = get_transient( 'sawerna_test_http_log' );
			delete_transient( 'sawerna_test_http_log' );
			wp_send_json( is_array( $log ) ? $log : array() );
		}

		// Test data only: everything on the reserved @sawerna-test.invalid domain.
		if ( 'nl_cleanup' === $action ) {
			global $wpdb;
			$ids = get_posts(
				array(
					'post_type'      => 'sawerna_subscriber',
					'post_status'    => 'any',
					'posts_per_page' => -1,
					'fields'         => 'ids',
					's'              => '@sawerna-test.invalid',
				)
			);
			foreach ( $ids as $id ) {
				if ( false !== strpos( (string) get_the_title( $id ), '@sawerna-test.invalid' ) ) {
					wp_delete_post( $id, true );
				}
			}
			$coupons = get_posts(
				array(
					'post_type'      => 'shop_coupon',
					'post_status'    => 'any',
					'posts_per_page' => -1,
					'fields'         => 'ids',
					'meta_query'     => array( array( 'key' => 'customer_email', 'value' => 'sawerna-test.invalid', 'compare' => 'LIKE' ) ),
				)
			);
			foreach ( $coupons as $id ) {
				wp_delete_post( $id, true );
			}
			$wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE '\_transient\_sawerna\_nl\_rl\_%' OR option_name LIKE '\_transient\_timeout\_sawerna\_nl\_rl\_%' OR option_name LIKE '\_transient\_sawerna\_nl\_coupons\_%' OR option_name LIKE '\_transient\_timeout\_sawerna\_nl\_coupons\_%'" );
			wp_send_json( array( 'subscribers' => count( $ids ), 'coupons' => count( $coupons ) ) );
		}

		if ( 'nl_subscriber' === $action ) {
			$email = sanitize_email( wp_unslash( $_GET['email'] ?? '' ) );
			if ( ! str_ends_with( $email, '@sawerna-test.invalid' ) ) {
				wp_die( 'Test emails only', 403 );
			}
			$found = get_posts( array( 'post_type' => 'sawerna_subscriber', 'post_status' => 'any', 'title' => $email, 'posts_per_page' => 5, 'fields' => 'ids' ) );
			$out   = array( 'count' => count( $found ) );
			if ( $found ) {
				$meta          = get_post_meta( $found[0] );
				$out['status'] = $meta['_sync_status'][0] ?? '';
				$out['code']   = $meta['_coupon_code'][0] ?? '';
				$out['skipped'] = $meta['_coupon_skipped'][0] ?? '';
				$out['normalized'] = $meta['_email_normalized'][0] ?? '';
				$out['raw_ip'] = isset( $_SERVER['REMOTE_ADDR'] ) && false !== strpos( wp_json_encode( $meta ), (string) $_SERVER['REMOTE_ADDR'] );
				if ( $out['code'] && function_exists( 'wc_get_coupon_id_by_code' ) ) {
					$coupon        = new WC_Coupon( $out['code'] );
					$out['coupon'] = array(
						'type'     => $coupon->get_discount_type(),
						'amount'   => (float) $coupon->get_amount(),
						'limit'    => $coupon->get_usage_limit(),
						'emails'   => $coupon->get_email_restrictions(),
						'expires'  => $coupon->get_date_expires() ? $coupon->get_date_expires()->getTimestamp() : 0,
					);
				}
			}
			wp_send_json( $out );
		}

		if ( 'patterns' === $action ) {
			$out = array();
			foreach ( WP_Block_Patterns_Registry::get_instance()->get_all_registered() as $pattern ) {
				if ( 0 === strpos( $pattern['name'], 'sawerna/' ) ) {
					$out[] = array(
						'name'       => $pattern['name'],
						'title'      => $pattern['title'],
						'postTypes'  => $pattern['postTypes'] ?? array(),
						'blockTypes' => $pattern['blockTypes'] ?? array(),
						'html'       => do_shortcode( do_blocks( $pattern['content'] ) ),
					);
				}
			}
			wp_send_json( $out );
		}

		if ( 'templates' === $action ) {
			// "Loo mallist" templates: both variants rendered server-side. Param image=<attachment ID> fills the
			// empty image of banner / image-text components so they render (templates ship without an image).
			if ( ! function_exists( 'sawerna_html_block_templates' ) && defined( 'WP_PLUGIN_DIR' ) ) {
				require_once WP_PLUGIN_DIR . '/sawerna-core/includes/html-block-admin.php'; // Admin-only file.
			}
			$image = absint( $_GET['image'] ?? 0 );
			add_filter( 'sawerna_shortcode_cache_enabled', '__return_false' );
			if ( $image ) {
				add_filter(
					'render_block_data',
					function ( $block ) use ( $image ) {
						if ( in_array( $block['blockName'] ?? '', array( 'sawerna/banner', 'sawerna/image-text' ), true ) && empty( $block['attrs']['imageId'] ) ) {
							$block['attrs']['imageId'] = $image;
						}
						return $block;
					}
				);
			}
			$fill = function ( array $elements ) use ( &$fill, $image ) {
				foreach ( $elements as &$el ) {
					if ( $image && in_array( $el['widgetType'] ?? '', array( 'sawerna_banner', 'sawerna_image_text' ), true ) && empty( $el['settings']['image']['id'] ) ) {
						$el['settings']['image'] = array( 'id' => $image, 'url' => (string) wp_get_attachment_url( $image ) );
					}
					$el['elements'] = $fill( $el['elements'] ?? array() );
				}
				return $elements;
			};
			$elementor = class_exists( '\Elementor\Plugin' ) && function_exists( 'sawerna_html_block_elementor_active' ) && sawerna_html_block_elementor_active();
			$out       = array();
			foreach ( sawerna_html_block_templates() as $slug => $template ) {
				$data    = sawerna_html_block_template_data( $slug );
				$el_html = '';
				if ( $elementor && $data ) {
					// Same as Elementor's Document::do_print_elements(): top-level instances, children print recursively.
					$data = json_decode( wp_json_encode( $fill( $data ) ), true ); // Stored (JSON) form.
					ob_start();
					foreach ( $data as $element_data ) {
						$element = \Elementor\Plugin::instance()->elements_manager->create_element_instance( $element_data );
						if ( $element ) {
							$element->print_element();
						}
					}
					$el_html = (string) ob_get_clean();
				}
				$out[] = array(
					'slug'           => $slug,
					'title'          => $template['title'],
					'combination'    => $template['combination'],
					'has_block'      => '' !== trim( $template['content'] ),
					'has_elementor'  => ! empty( $data ),
					'block_html'     => do_shortcode( do_blocks( $template['content'] ) ),
					'elementor_html' => $el_html,
				);
			}
			$aliases = array();
			foreach ( sawerna_html_block_template_aliases() as $old => $new ) {
				$aliases[ $old ] = sawerna_html_block_resolve_template_slug( $old );
			}
			wp_send_json( array( 'templates' => $out, 'aliases' => $aliases, 'elementor_active' => $elementor ) );
		}

		if ( 'flush' === $action ) {
			sawerna_flush_shortcode_cache();
			wp_send_json( array( 'version' => sawerna_get_shortcode_cache_version() ) );
		}

		if ( 'widgets' === $action ) {
			$names = array();
			if ( class_exists( '\Elementor\Plugin' ) ) {
				$names = array_keys( \Elementor\Plugin::instance()->widgets_manager->get_widget_types() );
			}
			wp_send_json( array_values( array_filter( $names, fn( $n ) => 0 === strpos( $n, 'sawerna_' ) ) ) );
		}

		if ( 'widget' === $action ) {
			$type   = sanitize_key( wp_unslash( $_GET['type'] ?? '' ) );
			$widget = \Elementor\Plugin::instance()->elements_manager->create_element_instance(
				array(
					'elType'     => 'widget',
					'widgetType' => $type,
					'id'         => 'sawtest1',
					'settings'   => isset( $_GET['settings'] ) ? (array) json_decode( wp_unslash( $_GET['settings'] ), true ) : array(),
				)
			);
			header( 'Content-Type: text/html; charset=utf-8' );
			if ( $widget ) {
				$widget->print_element();
			}
			exit;
		}

		if ( 'shortcode' === $action ) {
			$atts = array();
			foreach ( array( 'layout', 'category', 'limit', 'on_sale', 'show_delivery', 'orderby', 'order' ) as $key ) {
				if ( isset( $_GET[ $key ] ) ) {
					$atts[ $key ] = sanitize_text_field( wp_unslash( $_GET[ $key ] ) );
				}
			}
			$context = 0;
			if ( ! empty( $_GET['menu_cat'] ) ) {
				$term    = get_term_by( 'slug', sanitize_title( wp_unslash( $_GET['menu_cat'] ) ), 'product_cat' );
				$context = $term ? (int) $term->term_id : 0;
			}

			$shortcode = '[sawerna_products';
			foreach ( $atts as $key => $value ) {
				$shortcode .= ' ' . $key . '="' . esc_attr( $value ) . '"';
			}
			$shortcode .= ']';

			sawerna_menu_context_term_id( $context );
			$parsed = shortcode_parse_atts( substr( $shortcode, 17, -1 ) );
			$hit    = false !== get_transient( sawerna_get_shortcode_cache_key( 'sawerna_products', is_array( $parsed ) ? $parsed : array() ) );
			$html   = do_shortcode( $shortcode );
			sawerna_menu_context_term_id( 0 );

			header( 'X-Sawerna-Cache: ' . ( $hit ? 'HIT' : 'MISS' ) );
			get_header();
			echo '<main id="sawerna-test-output" style="max-width:1000px;margin:40px auto;padding:0 20px">' . $html . '</main>'; // phpcs:ignore WordPress.Security.EscapeOutput
			get_footer();
			exit;
		}
	}
);

/*
 * Product page design data hooks (product-design.spec.js).
 * Cookie sawerna_test_pp = {"colors":[ids],"note":"text","delivery":"text"} fills data the local catalogue lacks.
 */
if ( ! empty( $_COOKIE['sawerna_test_pp'] ) ) {
	$sawerna_test_pp = json_decode( wp_unslash( $_COOKIE['sawerna_test_pp'] ), true );
	if ( is_array( $sawerna_test_pp ) ) {
		if ( ! empty( $sawerna_test_pp['colors'] ) ) {
			add_filter(
				'sawerna_product_page_color_product_ids',
				function () use ( $sawerna_test_pp ) {
					return array_map( 'absint', (array) $sawerna_test_pp['colors'] );
				}
			);
		}
		if ( isset( $sawerna_test_pp['note'] ) ) {
			add_filter(
				'sawerna_product_page_gallery_note',
				function () use ( $sawerna_test_pp ) {
					return sanitize_text_field( (string) $sawerna_test_pp['note'] );
				}
			);
		}
		if ( ! empty( $sawerna_test_pp['vgallery'] ) ) {
			// Pretend every variation has "Variandi galerii" = these attachment IDs.
			add_filter(
				'sawerna_product_page_variation_gallery',
				function ( $items ) use ( $sawerna_test_pp ) {
					$items = is_array( $items ) ? $items : array();
					if ( ! function_exists( 'sawerna_product_page_gallery_item' ) ) {
						return $items;
					}
					$first = array_slice( $items, 0, 1 );
					$extra = array_filter( array_map( 'sawerna_product_page_gallery_item', array_map( 'absint', (array) $sawerna_test_pp['vgallery'] ) ) );
					return array_merge( $first, array_values( $extra ) );
				}
			);
		}
		if ( isset( $sawerna_test_pp['delivery'] ) ) {
			$sawerna_test_pp_delivery = function ( $options ) use ( $sawerna_test_pp ) {
				$options                      = is_array( $options ) ? $options : array();
				$options['delivery_row_text'] = sanitize_text_field( (string) $sawerna_test_pp['delivery'] );
				return $options;
			};
			add_filter( 'option_sawerna_product_page_options', $sawerna_test_pp_delivery );
			add_filter( 'default_option_sawerna_product_page_options', $sawerna_test_pp_delivery );
		}
	}
}

/*
 * Product data (product-data.spec.js).
 *
 * ?sawerna_test=pd_setup    Gives three products category-specific global attributes like the ERPLY-synced dev
 *                           data: Aspen OE (sofa, "Diivani laius (cm)" …), Roland (bed, "Voodi laius (cm)" …) and
 *                           Esto (table, "Laua laius (cm)" …), plus "Tellimise tarneaeg". Backs up what it replaces
 *                           (option sawerna_test_pd_backup). Idempotent.
 * ?sawerna_test=pd_cleanup  Restores the products and deletes the attributes it created (with their terms).
 * Cookie sawerna_test_thwepo=1  Loads ThemeHigh Extra Product Options for this request only (no activation, no DB
 *                           write) and adds a test section: the corner field "diivaninurgapoolsus" (default
 *                           "Vasakpoolne nurk"), a required field without default (sofas) and "Nurga käelisus" on
 *                           the bed (a corner field without a corner attribute).
 */
const SAWERNA_TEST_PD_BACKUP = 'sawerna_test_pd_backup';

/**
 * Test data: product ID => [ remove => taxonomies, add => [ slug => [ label, values ] ], dims => [l, w, h] ].
 *
 * @return array
 */
function sawerna_test_pd_plan(): array {
	return array(
		5475 => array( // Nurgadiivan "Aspen" OE (nurgadiivanid).
			'remove' => array( 'pa_laius-cm', 'pa_sugavus-cm', 'pa_korgus-cm', 'pa_istumiskorgus-cm', 'pa_istumissugavus-cm', 'pa_jalgade-korgus-cm' ),
			'add'    => array(
				'diivani-sugavus-cm'          => array( 'Diivani sügavus (cm)', array( '101' ) ),
				'diivani-laius-cm'            => array( 'Diivani laius (cm)', array( '305' ) ),
				'pesukast'                    => array( 'Pesukast', array( 'Jah' ) ),
				'diivani-nurgaosa-sugavus-cm' => array( 'Diivani nurgaosa sügavus (cm)', array( '220' ) ),
				'tellimise-tarneaeg'          => array( 'Tellimise tarneaeg', array( '4–6 nädalat' ) ),
			),
			'dims'   => array( '0', '0', '0' ),
		),
		2099 => array( // Pesukastiga voodi "Roland" (voodid): variations without stock management, in stock.
			'remove' => array( 'pa_pikkus-cm', 'pa_korgus-cm' ),
			'add'    => array(
				'voodi-laius-cm'     => array( 'Voodi laius (cm)', array( '140', '160', '180' ) ),
				'voodi-pikkus-cm'    => array( 'Voodi pikkus (cm)', array( '210' ) ),
				'voodi-korgus-cm'    => array( 'Voodi kõrgus (cm)', array( '0' ) ),
				'tellimise-tarneaeg' => array( 'Tellimise tarneaeg', array( '6–8 nädalat' ) ),
			),
			'dims'   => null,
		),
		1154 => array( // Tammepuidust söögilaud "Esto" 180x90 (lauad): managed stock, qty > 0.
			'remove' => array( 'pa_pikkus-cm', 'pa_laius-cm', 'pa_korgus-cm' ),
			'add'    => array(
				'laua-laius-cm'      => array( 'Laua laius (cm)', array( '90' ) ),
				'laua-pikkus-cm'     => array( 'Laua pikkus (cm)', array( '180' ) ),
				'laua-korgus-cm'     => array( 'Laua kõrgus (cm)', array( '75' ) ),
				'tellimise-tarneaeg' => array( 'Tellimise tarneaeg', array( '2–3 nädalat' ) ),
			),
			'dims'   => array( '0', '0', '0' ),
		),
	);
}

/**
 * Attribute data for the backup.
 *
 * @param WC_Product_Attribute $attribute Attribute.
 * @return array
 */
function sawerna_test_pd_attribute_data( WC_Product_Attribute $attribute ): array {
	return array(
		'id'        => $attribute->get_id(),
		'name'      => $attribute->get_name(),
		'options'   => $attribute->get_options(),
		'position'  => $attribute->get_position(),
		'visible'   => $attribute->get_visible(),
		'variation' => $attribute->get_variation(),
	);
}

/**
 * Term IDs of one product's values (the same taxonomy holds other products' values too).
 *
 * @param array    $terms    taxonomy => [ value => term ID ].
 * @param string   $taxonomy Taxonomy.
 * @param string[] $values   Values.
 * @return int[]
 */
function sawerna_test_pd_term_ids( array $terms, string $taxonomy, array $values ): array {
	$ids = array();
	foreach ( $values as $value ) {
		if ( isset( $terms[ $taxonomy ][ $value ] ) ) {
			$ids[] = (int) $terms[ $taxonomy ][ $value ];
		}
	}
	return $ids;
}

/**
 * Create the test data.
 *
 * @return array
 */
function sawerna_test_pd_setup(): array {
	$backup = get_option( SAWERNA_TEST_PD_BACKUP );
	if ( is_array( $backup ) ) {
		return array( 'status' => 'exists', 'backup' => $backup );
	}

	$backup = array( 'created' => array(), 'products' => array() );
	$plan   = sawerna_test_pd_plan();

	// Global attributes (wc_create_attribute) and their terms; register the taxonomy for this request.
	$terms = array();
	foreach ( $plan as $product_plan ) {
		foreach ( $product_plan['add'] as $slug => $definition ) {
			$taxonomy = wc_attribute_taxonomy_name( $slug );
			$id       = wc_attribute_taxonomy_id_by_name( $slug );
			if ( ! $id ) {
				$id = wc_create_attribute( array( 'name' => $definition[0], 'slug' => $slug, 'type' => 'select', 'order_by' => 'menu_order', 'has_archives' => false ) );
				if ( is_wp_error( $id ) ) {
					return array( 'status' => 'error', 'message' => $id->get_error_message(), 'slug' => $slug );
				}
				$backup['created'][ $slug ] = (int) $id;
			}
			if ( ! taxonomy_exists( $taxonomy ) ) {
				register_taxonomy( $taxonomy, array( 'product' ), array( 'hierarchical' => false, 'show_ui' => false, 'query_var' => true, 'rewrite' => false ) );
			}
			foreach ( $definition[1] as $value ) {
				$term = get_term_by( 'name', $value, $taxonomy );
				if ( ! $term ) {
					$inserted = wp_insert_term( $value, $taxonomy );
					$term     = is_wp_error( $inserted ) ? null : get_term( (int) $inserted['term_id'], $taxonomy );
				}
				if ( $term instanceof WP_Term ) {
					$terms[ $taxonomy ][ $value ] = (int) $term->term_id;
				}
			}
		}
	}
	delete_transient( 'wc_attribute_taxonomies' );
	update_option( SAWERNA_TEST_PD_BACKUP, $backup, false ); // Created attributes are known even if a product save fails.

	foreach ( $plan as $product_id => $product_plan ) {
		$product = wc_get_product( $product_id );
		if ( ! $product instanceof WC_Product ) {
			continue;
		}

		$original = array();
		foreach ( $product->get_attributes() as $attribute ) {
			if ( $attribute instanceof WC_Product_Attribute ) {
				$original[] = sawerna_test_pd_attribute_data( $attribute );
			}
		}
		$backup['products'][ $product_id ] = array(
			'attributes' => $original,
			'dims'       => array( $product->get_length( 'edit' ), $product->get_width( 'edit' ), $product->get_height( 'edit' ) ),
		);
		update_option( SAWERNA_TEST_PD_BACKUP, $backup, false );

		$attributes = array();
		$position   = 0;
		foreach ( $product->get_attributes() as $key => $attribute ) {
			if ( ! in_array( $key, $product_plan['remove'], true ) ) {
				$attribute->set_position( $position++ );
				$attributes[ $key ] = $attribute;
			}
		}
		foreach ( $product_plan['add'] as $slug => $definition ) {
			$taxonomy  = wc_attribute_taxonomy_name( $slug );
			$attribute = new WC_Product_Attribute();
			$attribute->set_id( (int) wc_attribute_taxonomy_id_by_name( $slug ) );
			$attribute->set_name( $taxonomy );
			$attribute->set_options( sawerna_test_pd_term_ids( $terms, $taxonomy, $definition[1] ) );
			$attribute->set_position( $position++ );
			$attribute->set_visible( true );
			$attribute->set_variation( false );
			$attributes[ $taxonomy ] = $attribute;
		}
		$product->set_attributes( $attributes );
		if ( is_array( $product_plan['dims'] ) ) {
			$product->set_length( $product_plan['dims'][0] );
			$product->set_width( $product_plan['dims'][1] );
			$product->set_height( $product_plan['dims'][2] );
		}
		$product->save();
		// Terms were assigned before the product save; make sure the relationships exist for every new taxonomy.
		foreach ( $product_plan['add'] as $slug => $definition ) {
			$taxonomy = wc_attribute_taxonomy_name( $slug );
			wp_set_object_terms( $product_id, sawerna_test_pd_term_ids( $terms, $taxonomy, $definition[1] ), $taxonomy );
		}
		wc_delete_product_transients( $product_id );
		delete_transient( 'sawerna_card_dlv_' . $product_id );
	}

	return array( 'status' => 'created', 'backup' => $backup );
}

/**
 * Restore the products and delete the created attributes.
 *
 * @return array
 */
function sawerna_test_pd_cleanup(): array {
	$backup = get_option( SAWERNA_TEST_PD_BACKUP );
	if ( ! is_array( $backup ) ) {
		return array( 'status' => 'nothing' );
	}

	$plan = sawerna_test_pd_plan();
	foreach ( (array) ( $backup['products'] ?? array() ) as $product_id => $saved ) {
		$product = wc_get_product( (int) $product_id );
		if ( ! $product instanceof WC_Product ) {
			continue;
		}
		$attributes = array();
		foreach ( (array) $saved['attributes'] as $data ) {
			$attribute = new WC_Product_Attribute();
			$attribute->set_id( (int) $data['id'] );
			$attribute->set_name( (string) $data['name'] );
			$attribute->set_options( (array) $data['options'] );
			$attribute->set_position( (int) $data['position'] );
			$attribute->set_visible( (bool) $data['visible'] );
			$attribute->set_variation( (bool) $data['variation'] );
			$attributes[ sanitize_title( (string) $data['name'] ) ] = $attribute;
		}
		$product->set_attributes( $attributes );
		$product->set_length( (string) $saved['dims'][0] );
		$product->set_width( (string) $saved['dims'][1] );
		$product->set_height( (string) $saved['dims'][2] );
		$product->save();
		foreach ( (array) ( $plan[ (int) $product_id ]['add'] ?? array() ) as $slug => $definition ) {
			wp_set_object_terms( (int) $product_id, array(), wc_attribute_taxonomy_name( $slug ) );
		}
		wc_delete_product_transients( (int) $product_id );
		delete_transient( 'sawerna_card_dlv_' . (int) $product_id );
	}

	foreach ( (array) ( $backup['created'] ?? array() ) as $slug => $id ) {
		$taxonomy = wc_attribute_taxonomy_name( (string) $slug );
		if ( ! taxonomy_exists( $taxonomy ) ) {
			register_taxonomy( $taxonomy, array( 'product' ), array( 'hierarchical' => false, 'show_ui' => false, 'rewrite' => false ) );
		}
		foreach ( get_terms( array( 'taxonomy' => $taxonomy, 'hide_empty' => false, 'fields' => 'ids' ) ) as $term_id ) {
			wp_delete_term( (int) $term_id, $taxonomy );
		}
		wc_delete_attribute( (int) $id );
	}
	delete_transient( 'wc_attribute_taxonomies' );
	delete_option( SAWERNA_TEST_PD_BACKUP );

	return array( 'status' => 'restored', 'backup' => $backup );
}

add_action(
	'template_redirect',
	function () {
		$action = isset( $_GET['sawerna_test'] ) ? sanitize_key( wp_unslash( $_GET['sawerna_test'] ) ) : '';
		if ( 'pd_setup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_pd_setup() );
		}
		if ( 'pd_cleanup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_pd_cleanup() );
		}
	},
	5
);

if ( ! empty( $_COOKIE['sawerna_test_thwepo'] ) && file_exists( WP_PLUGIN_DIR . '/woocommerce-extra-product-options-pro/woocommerce-extra-product-options-pro.php' ) ) {
	// Corner linking is explicit-only: list the test corner fields as an admin would in Tooteleht settings.
	add_filter(
		'sawerna_thwepo_corner_field_names',
		static function ( $names ) {
			return array_merge( (array) $names, array( 'diivaninurgapoolsus', 'sawerna_test_nurga_kaelisus' ) );
		}
	);
	// Request-scoped "activation": mu-plugins load before the active plugin list is read.
	add_filter(
		'option_active_plugins',
		function ( $plugins ) {
			$plugins = is_array( $plugins ) ? $plugins : array();
			$file    = 'woocommerce-extra-product-options-pro/woocommerce-extra-product-options-pro.php';
			if ( ! in_array( $file, $plugins, true ) ) {
				$plugins[] = $file;
			}
			return $plugins;
		}
	);

	add_filter(
		'option_thwepo_custom_sections',
		function ( $sections ) {
			if ( ! class_exists( 'WEPO_Product_Page_Section' ) || ! class_exists( 'THWEPO_Utils_Condition' ) ) {
				return $sections;
			}
			$sections = is_array( $sections ) ? $sections : array();
			$image    = function ( $id ) {
				$thumb = (string) wp_get_attachment_image_url( $id, 'thumbnail' );
				$full  = (string) wp_get_attachment_image_url( $id, 'full' );
				return (string) wp_json_encode( array( 'image_id' => $id, 'thumbnail' => $thumb ? $thumb : 'https://sawernau.local/wp-includes/images/media/default.svg', 'full_image' => $full ) );
			};
			$rules    = function ( $type, array $operand ) {
				$json = rawurlencode( (string) wp_json_encode( array( array( array( array( array( 'operand_type' => $type, 'operator' => 'equals', 'operand' => $operand ) ) ) ) ) ) );
				return array( $json, THWEPO_Utils_Condition::prepare_conditional_rules( array( 'i_rules' => $json ), false ) );
			};
			$field    = function ( $class, $name, $title, array $options, $required, $value, array $rule ) {
				$field = new $class();
				$opts  = array();
				foreach ( $options as $key => $image_json ) {
					$opts[ $key ] = array( 'key' => $key, 'text' => $key, 'price' => '', 'price_type' => '', 'image' => $image_json );
				}
				foreach ( array(
					'id'                     => $name,
					'name'                   => $name,
					'title'                  => $title,
					'title_type'             => 'label',
					'title_position'         => 'left',
					'value'                  => $value,
					'options'                => $opts,
					'options_json'           => rawurlencode( (string) wp_json_encode( $opts ) ),
					'required'               => $required ? 1 : 0,
					'enabled'                => 1,
					'show_price_label'       => 'yes',
					'show_price_in_order'    => 'yes',
					'option_text_position'   => 'below',
					'rules_action'           => 'show',
					'conditional_rules_json' => $rule[0],
					'conditional_rules'      => $rule[1],
				) as $property => $property_value ) {
					$field->set_property( $property, $property_value );
				}
				return $field;
			};

			$sofas = $rules( 'category', array( 'nurgadiivanid' ) );
			$bed   = $rules( 'product', array( '2099' ) );
			$left  = $image( 4469 );
			$right = $image( 4840 );

			$section = new WEPO_Product_Page_Section();
			foreach ( array(
				'id'           => 'sawerna_test',
				'name'         => 'sawerna_test',
				'title'        => 'Sawerna test',
				'position'     => 'woo_before_add_to_cart_button',
				'show_title'   => 0,
				'rules_action' => 'show',
				'fields'       => array(
					'diivaninurgapoolsus'         => $field( 'WEPO_Product_Field_ImageGroup', 'diivaninurgapoolsus', 'Vali nurga käelisus', array( 'Vasakpoolne nurk' => $left, 'Parempoolne nurk' => $right ), true, 'Vasakpoolne nurk', $sofas ),
					'sawerna_test_kohustuslik'    => $field( 'WEPO_Product_Field_ImageGroup', 'sawerna_test_kohustuslik', 'Vali tugipadjad', array( 'Kaks patja' => $left, 'Neli patja' => $right ), true, '', $sofas ),
					'sawerna_test_nurga_kaelisus' => $field( 'WEPO_Product_Field_Radio', 'sawerna_test_nurga_kaelisus', 'Nurga käelisus', array( 'Vasak nurk' => '', 'Parem nurk' => '' ), false, '', $bed ),
				),
			) as $property => $property_value ) {
				$section->set_property( $property, $property_value );
			}
			$sections['sawerna_test'] = $section;

			return $sections;
		},
		5
	);
}

// Cookie sawerna_test_home=old|new: force the homepage design toggle ("Uus avalehe kujundus") for this request, no DB write.
if ( ! empty( $_COOKIE['sawerna_test_home'] ) ) {
	$sawerna_test_home = 'old' !== sanitize_key( wp_unslash( $_COOKIE['sawerna_test_home'] ) );
	add_filter( 'sawerna_home_design_enabled', fn() => $sawerna_test_home );
}

// Cookie sawerna_test_queries=1: append the request's database query count as an HTML comment (homepage.spec.js).
if ( ! empty( $_COOKIE['sawerna_test_queries'] ) ) {
	add_action(
		'shutdown',
		function () {
			if ( ! wp_doing_ajax() && ! defined( 'REST_REQUEST' ) ) {
				echo "\n<!-- sawerna-queries:" . (int) get_num_queries() . ' -->';
			}
		},
		99
	);
}

/*
 * Homepage data for this request only (homepage.spec.js), no DB write:
 * Cookie sawerna_test_home_design=<JSON>  "Lehe valikud → Avaleht" new design form values, run through the real
 *                                         sanitize callback (sawerna_home_design_sanitize()).
 * Cookie sawerna_test_home_slides=<JSON>  Wide hero slides (list), run through sawerna_sanitize_homepage_wide_slides().
 */
if ( ! empty( $_COOKIE['sawerna_test_home_design'] ) ) {
	// mu-plugins load before WordPress slashes $_COOKIE, so the raw value is the JSON (no wp_unslash: it would eat "\n").
	$sawerna_test_home_design = json_decode( (string) $_COOKIE['sawerna_test_home_design'], true );
	if ( is_array( $sawerna_test_home_design ) ) {
		$sawerna_test_home_design['visible_old_form'] = 1; // Complete form: the sanitizer must not read the stored option.
		add_filter(
			'pre_option_sawerna_home_design',
			function () use ( $sawerna_test_home_design ) {
				static $busy = false;
				if ( $busy || ! function_exists( 'sawerna_home_design_sanitize' ) ) {
					return false;
				}
				$busy  = true;
				$value = sawerna_home_design_sanitize( $sawerna_test_home_design );
				$busy  = false;
				return $value;
			}
		);
	}
}
if ( ! empty( $_COOKIE['sawerna_test_home_slides'] ) ) {
	$sawerna_test_home_slides = json_decode( (string) $_COOKIE['sawerna_test_home_slides'], true );
	if ( is_array( $sawerna_test_home_slides ) ) {
		add_filter(
			'pre_option',
			function ( $pre, $option ) use ( $sawerna_test_home_slides ) {
				if ( 0 !== strpos( (string) $option, 'sawerna_homepage_slides_' ) || ! function_exists( 'sawerna_sanitize_homepage_wide_slides' ) ) {
					return $pre;
				}
				return array(
					'hero_wide'   => sawerna_sanitize_homepage_wide_slides( $sawerna_test_home_slides ),
					'hero_narrow' => array(),
				);
			},
			10,
			2
		);
	}
}

/*
 * Colour tiles (product-design.spec.js, product-archive.spec.js): a "Dekoratiivpadi Kera"-like product.
 *
 * ?sawerna_test=kera_setup    Creates a variable product (parent image 178) with five pa_kangas test terms:
 *                             A (own photo 5501), B (own photo 5497), C (no photo, fabric sample 179 as term meta),
 *                             D (no photo, no sample: the "Vito 91" case), E (variation image = parent's main image).
 *                             Category "sawerna-test-kera". Stores the IDs in option sawerna_test_kera. Idempotent.
 * ?sawerna_test=kera_cleanup  Deletes the product, its variations, the terms and the category.
 */
const SAWERNA_TEST_KERA = 'sawerna_test_kera';

function sawerna_test_kera_setup(): array {
	$saved = get_option( SAWERNA_TEST_KERA );
	if ( is_array( $saved ) && ! empty( $saved['product'] ) && wc_get_product( (int) $saved['product'] ) ) {
		return $saved + array( 'status' => 'exists' );
	}

	$fabrics = array(
		'a' => array( 'Test Kera A', 5501, 0 ),
		'b' => array( 'Test Kera B', 5497, 0 ),
		'c' => array( 'Test Kera C', 0, 179 ),
		'd' => array( 'Test Kera D', 0, 0 ),
		'e' => array( 'Test Kera E', 178, 0 ),
	);
	$terms   = array();
	foreach ( $fabrics as $key => $fabric ) {
		$slug = 'sawerna-test-kera-' . $key;
		$term = get_term_by( 'slug', $slug, 'pa_kangas' );
		$id   = $term ? (int) $term->term_id : (int) ( wp_insert_term( $fabric[0], 'pa_kangas', array( 'slug' => $slug ) )['term_id'] ?? 0 );
		if ( $fabric[2] ) {
			update_term_meta( $id, 'sawerna_swatch_image', (int) $fabric[2] );
		}
		$terms[ $key ] = $id;
	}

	$cat     = get_term_by( 'slug', 'sawerna-test-kera', 'product_cat' );
	$cat_id  = $cat ? (int) $cat->term_id : (int) ( wp_insert_term( 'Sawerna test Kera', 'product_cat', array( 'slug' => 'sawerna-test-kera' ) )['term_id'] ?? 0 );

	$product = new WC_Product_Variable();
	$product->set_name( 'Dekoratiivpadi Kera (test)' );
	$product->set_status( 'publish' );
	$product->set_image_id( 178 );
	$product->set_category_ids( array( $cat_id ) );
	$attribute = new WC_Product_Attribute();
	$attribute->set_id( wc_attribute_taxonomy_id_by_name( 'pa_kangas' ) );
	$attribute->set_name( 'pa_kangas' );
	$attribute->set_options( array_values( $terms ) );
	$attribute->set_visible( true );
	$attribute->set_variation( true );
	$product->set_attributes( array( $attribute ) );
	$product_id = $product->save();

	$variations = array();
	foreach ( $fabrics as $key => $fabric ) {
		$variation = new WC_Product_Variation();
		$variation->set_parent_id( $product_id );
		$variation->set_attributes( array( 'pa_kangas' => 'sawerna-test-kera-' . $key ) );
		$variation->set_regular_price( '39' );
		$variation->set_stock_status( 'instock' );
		if ( $fabric[1] ) {
			$variation->set_image_id( (int) $fabric[1] );
		}
		$variations[ $key ] = $variation->save();
	}
	WC_Product_Variable::sync( $product_id );
	wc_delete_product_transients( $product_id );

	$saved = array(
		'product'    => $product_id,
		'url'        => (string) wp_make_link_relative( get_permalink( $product_id ) ),
		'category'   => (string) wp_make_link_relative( get_term_link( $cat_id, 'product_cat' ) ),
		'cat_id'     => $cat_id,
		'terms'      => $terms,
		'variations' => $variations,
	);
	update_option( SAWERNA_TEST_KERA, $saved, false );

	return $saved + array( 'status' => 'created' );
}

function sawerna_test_kera_cleanup(): array {
	$saved = get_option( SAWERNA_TEST_KERA );
	if ( ! is_array( $saved ) ) {
		return array( 'status' => 'nothing' );
	}
	$product = wc_get_product( (int) $saved['product'] );
	if ( $product ) {
		foreach ( $product->get_children() as $child_id ) {
			wp_delete_post( (int) $child_id, true );
		}
		wp_delete_post( (int) $saved['product'], true );
	}
	foreach ( (array) $saved['terms'] as $term_id ) {
		wp_delete_term( (int) $term_id, 'pa_kangas' );
	}
	wp_delete_term( (int) $saved['cat_id'], 'product_cat' );
	delete_option( SAWERNA_TEST_KERA );

	return array( 'status' => 'deleted' );
}

/*
 * Mixed fabric tiles (product-design.spec.js): a second Kera-like product whose fabrics mix own variation photos,
 * sample images and plain hex colours, as on the client's stage (Vito 03/77/91/…).
 *
 * ?sawerna_test=kera_mix_setup    Creates "Dekoratiivpadi Kera mix (test)" (parent image 178) with pa_kangas test terms:
 *                                 A own photo 5501 (term also has a colour: the photo wins), B own photo 5497,
 *                                 C sample image 179 only, F colour #7a5c3e only, G colour 2f6b4f only (no "#"),
 *                                 H sample image 180 and colour #aa0000 (image swatch type: the image wins),
 *                                 E variation image = parent's main image + colour #c9b79c (the colour, never the
 *                                 parent photo), D nothing (neutral box). Option sawerna_test_kera_mix. Idempotent.
 * ?sawerna_test=kera_mix_cleanup  Deletes the product, its variations, the terms and the category.
 */
const SAWERNA_TEST_KERA_MIX = 'sawerna_test_kera_mix';

function sawerna_test_kera_mix_setup(): array {
	$saved = get_option( SAWERNA_TEST_KERA_MIX );
	if ( is_array( $saved ) && ! empty( $saved['product'] ) && wc_get_product( (int) $saved['product'] ) ) {
		return $saved + array( 'status' => 'exists' );
	}

	// key => name, variation image, sample image, colour.
	$fabrics = array(
		'a' => array( 'Test Mix A', 5501, 0, '#335544' ),
		'b' => array( 'Test Mix B', 5497, 0, '' ),
		'c' => array( 'Test Mix C', 0, 179, '' ),
		'f' => array( 'Test Mix F', 0, 0, '#7a5c3e' ),
		'g' => array( 'Test Mix G', 0, 0, '2f6b4f' ),
		'h' => array( 'Test Mix H', 0, 180, '#aa0000' ),
		'e' => array( 'Test Mix E', 178, 0, '#c9b79c' ),
		'd' => array( 'Test Mix D', 0, 0, '' ),
	);
	$terms   = array();
	foreach ( $fabrics as $key => $fabric ) {
		$slug = 'sawerna-test-keramix-' . $key;
		$term = get_term_by( 'slug', $slug, 'pa_kangas' );
		$id   = $term ? (int) $term->term_id : (int) ( wp_insert_term( $fabric[0], 'pa_kangas', array( 'slug' => $slug ) )['term_id'] ?? 0 );
		if ( $fabric[2] ) {
			update_term_meta( $id, 'sawerna_swatch_image', (int) $fabric[2] );
		}
		if ( $fabric[3] ) {
			update_term_meta( $id, 'sawerna_swatch_color', $fabric[3] );
		}
		$terms[ $key ] = $id;
	}

	$cat    = get_term_by( 'slug', 'sawerna-test-kera-mix', 'product_cat' );
	$cat_id = $cat ? (int) $cat->term_id : (int) ( wp_insert_term( 'Sawerna test Kera mix', 'product_cat', array( 'slug' => 'sawerna-test-kera-mix' ) )['term_id'] ?? 0 );

	$product = new WC_Product_Variable();
	$product->set_name( 'Dekoratiivpadi Kera mix (test)' );
	$product->set_status( 'publish' );
	$product->set_image_id( 178 );
	$product->set_gallery_image_ids( array( 5501, 5497 ) );
	$product->set_category_ids( array( $cat_id ) );
	$attribute = new WC_Product_Attribute();
	$attribute->set_id( wc_attribute_taxonomy_id_by_name( 'pa_kangas' ) );
	$attribute->set_name( 'pa_kangas' );
	$attribute->set_options( array_values( $terms ) );
	$attribute->set_visible( true );
	$attribute->set_variation( true );
	$product->set_attributes( array( $attribute ) );
	$product_id = $product->save();

	$variations = array();
	foreach ( $fabrics as $key => $fabric ) {
		$variation = new WC_Product_Variation();
		$variation->set_parent_id( $product_id );
		$variation->set_attributes( array( 'pa_kangas' => 'sawerna-test-keramix-' . $key ) );
		$variation->set_regular_price( '39' );
		$variation->set_stock_status( 'instock' );
		if ( $fabric[1] ) {
			$variation->set_image_id( (int) $fabric[1] );
		}
		$variations[ $key ] = $variation->save();
	}
	WC_Product_Variable::sync( $product_id );
	wc_delete_product_transients( $product_id );

	$saved = array(
		'product'    => $product_id,
		'url'        => (string) wp_make_link_relative( get_permalink( $product_id ) ),
		'category'   => (string) wp_make_link_relative( get_term_link( $cat_id, 'product_cat' ) ),
		'cat_id'     => $cat_id,
		'terms'      => $terms,
		'variations' => $variations,
	);
	update_option( SAWERNA_TEST_KERA_MIX, $saved, false );

	return $saved + array( 'status' => 'created' );
}

function sawerna_test_kera_mix_cleanup(): array {
	$saved = get_option( SAWERNA_TEST_KERA_MIX );
	if ( ! is_array( $saved ) ) {
		return array( 'status' => 'nothing' );
	}
	$product = wc_get_product( (int) $saved['product'] );
	if ( $product ) {
		foreach ( $product->get_children() as $child_id ) {
			wp_delete_post( (int) $child_id, true );
		}
		wp_delete_post( (int) $saved['product'], true );
	}
	foreach ( (array) $saved['terms'] as $term_id ) {
		wp_delete_term( (int) $term_id, 'pa_kangas' );
	}
	wp_delete_term( (int) $saved['cat_id'], 'product_cat' );
	delete_option( SAWERNA_TEST_KERA_MIX );
	wc_delete_product_transients();

	return array( 'status' => 'deleted' );
}

add_action(
	'template_redirect',
	function () {
		$action = isset( $_GET['sawerna_test'] ) ? sanitize_key( wp_unslash( $_GET['sawerna_test'] ) ) : '';
		if ( 'kera_setup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_kera_setup() );
		}
		if ( 'kera_cleanup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_kera_cleanup() );
		}
		if ( 'kera_mix_setup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_kera_mix_setup() );
		}
		if ( 'kera_mix_cleanup' === $action ) {
			nocache_headers();
			wp_send_json( sawerna_test_kera_mix_cleanup() );
		}
	},
	5
);

/*
 * Product page feature toggles for this request only, no DB write (product-extras.spec.js showroom test).
 * Cookie sawerna_test_pp_features=<JSON {"design": false, ...}> overrides sawerna_product_page_feature_enabled().
 */
if ( ! empty( $_COOKIE['sawerna_test_pp_features'] ) ) {
	$sawerna_test_pp_features = json_decode( (string) $_COOKIE['sawerna_test_pp_features'], true );
	if ( is_array( $sawerna_test_pp_features ) ) {
		add_filter(
			'sawerna_product_page_feature_enabled',
			function ( $enabled, $feature ) use ( $sawerna_test_pp_features ) {
				return array_key_exists( $feature, $sawerna_test_pp_features ) ? (bool) $sawerna_test_pp_features[ $feature ] : $enabled;
			},
			99,
			2
		);
	}
}

/*
 * Card colour row = real variation photos only (product-archive.spec.js). Own terms, category and option, so the
 * Kera fixture (shared with product-design.spec.js) is never touched.
 *
 * ?sawerna_test=cardphoto_setup    Category "sawerna-test-cardphoto" with three variable products (pa_kangas terms):
 *                                  photos  A 5501, B 5497, H 137, I 138 own photos; C fabric sample 179 only; D nothing.
 *                                  nophoto C sample only, D nothing, F + G the same own photo 228 (shared = not a photo).
 *                                  single  C only (one colour, sample only).
 *                                  Stores the IDs in option sawerna_test_cardphoto. Idempotent.
 * ?sawerna_test=cardphoto_cleanup  Deletes the products, variations, terms (and their meta) and the category.
 */
const SAWERNA_TEST_CARDPHOTO = 'sawerna_test_cardphoto';

function sawerna_test_cardphoto_setup(): array {
	$saved = get_option( SAWERNA_TEST_CARDPHOTO );
	if ( is_array( $saved ) && ! empty( $saved['products']['photos'] ) && wc_get_product( (int) $saved['products']['photos'] ) ) {
		return $saved + array( 'status' => 'exists' );
	}

	// Fabric key => array( label, sample attachment ID ).
	$fabrics = array(
		'a' => array( 'Test Foto A', 0 ),
		'b' => array( 'Test Foto B', 0 ),
		'c' => array( 'Test Foto C', 179 ),
		'd' => array( 'Test Foto D', 0 ),
		'f' => array( 'Test Foto F', 0 ),
		'g' => array( 'Test Foto G', 0 ),
		'h' => array( 'Test Foto H', 0 ),
		'i' => array( 'Test Foto I', 0 ),
	);
	$terms   = array();
	foreach ( $fabrics as $key => $fabric ) {
		$slug = 'sawerna-test-cardphoto-' . $key;
		$term = get_term_by( 'slug', $slug, 'pa_kangas' );
		$id   = $term ? (int) $term->term_id : (int) ( wp_insert_term( $fabric[0], 'pa_kangas', array( 'slug' => $slug ) )['term_id'] ?? 0 );
		if ( $fabric[1] ) {
			update_term_meta( $id, 'sawerna_swatch_image', (int) $fabric[1] );
		}
		$terms[ $key ] = $id;
	}

	$cat    = get_term_by( 'slug', 'sawerna-test-cardphoto', 'product_cat' );
	$cat_id = $cat ? (int) $cat->term_id : (int) ( wp_insert_term( 'Sawerna test Cardphoto', 'product_cat', array( 'slug' => 'sawerna-test-cardphoto' ) )['term_id'] ?? 0 );

	// Product key => array( name, fabric key => variation image ID ).
	$plan     = array(
		'photos'  => array( 'Kaardifoto mitu (test)', array( 'a' => 5501, 'b' => 5497, 'h' => 137, 'i' => 138, 'c' => 0, 'd' => 0 ) ),
		'nophoto' => array( 'Kaardifoto puudub (test)', array( 'c' => 0, 'd' => 0, 'f' => 228, 'g' => 228 ) ),
		'single'  => array( 'Kaardifoto üks (test)', array( 'c' => 0 ) ),
	);
	$products = array();
	foreach ( $plan as $product_key => $item ) {
		$product = new WC_Product_Variable();
		$product->set_name( $item[0] );
		$product->set_status( 'publish' );
		$product->set_image_id( 178 );
		$product->set_category_ids( array( $cat_id ) );
		$attribute = new WC_Product_Attribute();
		$attribute->set_id( wc_attribute_taxonomy_id_by_name( 'pa_kangas' ) );
		$attribute->set_name( 'pa_kangas' );
		$attribute->set_options( array_values( array_intersect_key( $terms, $item[1] ) ) );
		$attribute->set_visible( true );
		$attribute->set_variation( true );
		$product->set_attributes( array( $attribute ) );
		$product_id = $product->save();

		foreach ( $item[1] as $fabric_key => $image_id ) {
			$variation = new WC_Product_Variation();
			$variation->set_parent_id( $product_id );
			$variation->set_attributes( array( 'pa_kangas' => 'sawerna-test-cardphoto-' . $fabric_key ) );
			$variation->set_regular_price( '49' );
			$variation->set_stock_status( 'instock' );
			if ( $image_id ) {
				$variation->set_image_id( (int) $image_id );
			}
			$variation->save();
		}
		WC_Product_Variable::sync( $product_id );
		wc_delete_product_transients( $product_id );
		$products[ $product_key ] = $product_id;
	}

	$saved = array(
		'products' => $products,
		'category' => (string) wp_make_link_relative( get_term_link( $cat_id, 'product_cat' ) ),
		'cat_id'   => $cat_id,
		'terms'    => $terms,
	);
	update_option( SAWERNA_TEST_CARDPHOTO, $saved, false );

	return $saved + array( 'status' => 'created' );
}

function sawerna_test_cardphoto_cleanup(): array {
	$saved = get_option( SAWERNA_TEST_CARDPHOTO );
	if ( ! is_array( $saved ) ) {
		return array( 'status' => 'nothing' );
	}
	foreach ( (array) ( $saved['products'] ?? array() ) as $product_id ) {
		$product = wc_get_product( (int) $product_id );
		if ( $product ) {
			foreach ( $product->get_children() as $child_id ) {
				wp_delete_post( (int) $child_id, true );
			}
			wp_delete_post( (int) $product_id, true );
		}
	}
	foreach ( (array) $saved['terms'] as $term_id ) {
		wp_delete_term( (int) $term_id, 'pa_kangas' );
	}
	wp_delete_term( (int) $saved['cat_id'], 'product_cat' );
	delete_option( SAWERNA_TEST_CARDPHOTO );

	return array( 'status' => 'deleted' );
}

/*
 * Showroom locations default (product-extras.spec.js). Meta _sawerna_showroom_locations:
 *
 * ?sawerna_test=showroom_setup    default  simple, no meta at all              -> "E-poes" (default on read)
 *                                 empty    simple, stored array()              -> "E-poes" (empty = never set)
 *                                 none     simple, stored array( 'none' )      -> nothing (explicit none)
 *                                 salon    simple, online_only + tallinn_salon -> "E-poes" + Tallinn ("Salongid" row)
 *                                 variable parent no meta; variations: inherit (no meta), tallinn (tallinn_salon),
 *                                          none (array( 'none' )).
 *                                 Stores the IDs in option sawerna_test_showroom. Idempotent.
 * ?sawerna_test=showroom_admin    JSON: the admin meta box / variation field HTML rendered server-side for these
 *                                 products (pre-tick check), keyed like the setup IDs.
 * ?sawerna_test=showroom_cleanup  Deletes the products and variations.
 */
const SAWERNA_TEST_SHOWROOM = 'sawerna_test_showroom';

function sawerna_test_showroom_setup(): array {
	$saved = get_option( SAWERNA_TEST_SHOWROOM );
	if ( is_array( $saved ) && ! empty( $saved['products']['default'] ) && wc_get_product( (int) $saved['products']['default'] ) ) {
		return $saved + array( 'status' => 'exists' );
	}

	$simple   = array(
		'default' => array( 'Salongi vaikimisi (test)', null ),
		'empty'   => array( 'Salongi tühi (test)', array() ),
		'none'    => array( 'Salongi mitte kuskil (test)', array( 'none' ) ),
		'salon'   => array( 'Salongi Tallinn (test)', array( 'online_only', 'tallinn_salon' ) ),
	);
	$products = array();
	$urls     = array();
	foreach ( $simple as $key => $item ) {
		$product = new WC_Product_Simple();
		$product->set_name( $item[0] );
		$product->set_status( 'publish' );
		$product->set_regular_price( '19' );
		$product->set_image_id( 178 );
		if ( null !== $item[1] ) {
			$product->update_meta_data( '_sawerna_showroom_locations', $item[1] );
		}
		$products[ $key ] = $product->save();
		$urls[ $key ]     = (string) wp_make_link_relative( get_permalink( $products[ $key ] ) );
	}

	$product   = new WC_Product_Variable();
	$product->set_name( 'Salongi variatsioonid (test)' );
	$product->set_status( 'publish' );
	$product->set_image_id( 178 );
	$attribute = new WC_Product_Attribute();
	$attribute->set_name( 'Valik' );
	$attribute->set_options( array( 'inherit', 'tallinn', 'none' ) );
	$attribute->set_visible( true );
	$attribute->set_variation( true );
	$product->set_attributes( array( $attribute ) );
	$product_id = $product->save();

	$variations = array();
	foreach ( array( 'inherit' => null, 'tallinn' => array( 'tallinn_salon' ), 'none' => array( 'none' ) ) as $key => $meta ) {
		$variation = new WC_Product_Variation();
		$variation->set_parent_id( $product_id );
		$variation->set_attributes( array( 'valik' => $key ) );
		$variation->set_regular_price( '29' );
		$variation->set_stock_status( 'instock' );
		if ( null !== $meta ) {
			$variation->update_meta_data( '_sawerna_showroom_locations', $meta );
		}
		$variations[ $key ] = $variation->save();
	}
	WC_Product_Variable::sync( $product_id );
	wc_delete_product_transients( $product_id );
	$products['variable'] = $product_id;
	$urls['variable']     = (string) wp_make_link_relative( get_permalink( $product_id ) );

	$saved = array(
		'products'   => $products,
		'urls'       => $urls,
		'variations' => $variations,
	);
	update_option( SAWERNA_TEST_SHOWROOM, $saved, false );

	return $saved + array( 'status' => 'created' );
}

function sawerna_test_showroom_admin(): array {
	$saved = get_option( SAWERNA_TEST_SHOWROOM );
	if ( ! is_array( $saved ) || ! function_exists( 'sawerna_single_product_product_data_fields' ) ) {
		return array();
	}

	$out = array(
		'products'   => array(),
		'variations' => array(),
	);
	foreach ( (array) $saved['products'] as $key => $product_id ) {
		$GLOBALS['post'] = get_post( (int) $product_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- the meta box reads global $post.
		ob_start();
		sawerna_single_product_product_data_fields();
		$out['products'][ $key ] = (string) ob_get_clean();
	}
	foreach ( (array) $saved['variations'] as $key => $variation_id ) {
		ob_start();
		sawerna_single_product_variation_data_fields( 0, array(), get_post( (int) $variation_id ) );
		$out['variations'][ $key ] = (string) ob_get_clean();
	}
	wp_reset_postdata();

	return $out;
}

function sawerna_test_showroom_cleanup(): array {
	$saved = get_option( SAWERNA_TEST_SHOWROOM );
	if ( ! is_array( $saved ) ) {
		return array( 'status' => 'nothing' );
	}
	foreach ( (array) $saved['products'] as $product_id ) {
		$product = wc_get_product( (int) $product_id );
		if ( $product ) {
			foreach ( $product->get_children() as $child_id ) {
				wp_delete_post( (int) $child_id, true );
			}
			wp_delete_post( (int) $product_id, true );
		}
	}
	delete_option( SAWERNA_TEST_SHOWROOM );

	return array( 'status' => 'deleted' );
}

add_action(
	'template_redirect',
	function () {
		$action    = isset( $_GET['sawerna_test'] ) ? sanitize_key( wp_unslash( $_GET['sawerna_test'] ) ) : '';
		$endpoints = array(
			'cardphoto_setup'   => 'sawerna_test_cardphoto_setup',
			'cardphoto_cleanup' => 'sawerna_test_cardphoto_cleanup',
			'showroom_setup'    => 'sawerna_test_showroom_setup',
			'showroom_admin'    => 'sawerna_test_showroom_admin',
			'showroom_cleanup'  => 'sawerna_test_showroom_cleanup',
		);
		if ( isset( $endpoints[ $action ] ) ) {
			nocache_headers();
			wp_send_json( call_user_func( $endpoints[ $action ] ) );
		}
	},
	5
);
