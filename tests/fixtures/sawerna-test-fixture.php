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

$sawerna_test_host = isset( $_SERVER['HTTP_HOST'] ) ? (string) $_SERVER['HTTP_HOST'] : '';
if ( ! defined( 'WP_DEBUG' ) || ! WP_DEBUG || ! preg_match( '/\.local$/', $sawerna_test_host ) ) {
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
