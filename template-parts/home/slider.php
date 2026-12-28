<?php
/**
 * One of the previous design's product sliders inside the new design (optional, off by default). Products and the
 * "more" link come from the existing homepage options; heading and link text from the new design settings.
 *
 * @package Sawerna
 *
 * @var array $args { key, home, settings }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_key      = isset( $args['key'] ) ? (string) $args['key'] : '';
$sawerna_hp_home     = isset( $args['home'] ) ? (array) $args['home'] : array();
$sawerna_hp_settings = isset( $args['settings'] ) ? (array) $args['settings'] : array();
$sawerna_hp_shop     = ! empty( $sawerna_hp_home['products_archive_url'] ) ? (string) $sawerna_hp_home['products_archive_url'] : '';
$sawerna_hp_map      = array(
	'new_products'     => array( 'sawerna_get_homepage_new_products', 'products_archive_url' ),
	'sale'             => array( 'sawerna_get_homepage_sale_products', 'sale_archive_url' ),
	'best_sellers'     => array( 'sawerna_get_homepage_best_sellers', 'best_sellers_archive_url' ),
	'factory_products' => array( 'sawerna_get_homepage_factory_products', 'factory_archive_url' ),
);

if ( ! isset( $sawerna_hp_map[ $sawerna_hp_key ] ) || ! function_exists( $sawerna_hp_map[ $sawerna_hp_key ][0] ) ) {
	return;
}

$sawerna_hp_products = call_user_func( $sawerna_hp_map[ $sawerna_hp_key ][0], $sawerna_hp_home );
if ( empty( $sawerna_hp_products ) ) {
	return;
}

$sawerna_hp_url = ! empty( $sawerna_hp_home[ $sawerna_hp_map[ $sawerna_hp_key ][1] ] ) ? (string) $sawerna_hp_home[ $sawerna_hp_map[ $sawerna_hp_key ][1] ] : $sawerna_hp_shop;
$sawerna_hp_id  = 'sawerna-hp-' . str_replace( '_', '-', $sawerna_hp_key ) . '-title';
?>
<section class="sawerna-hp-section sawerna-hp-slider" aria-labelledby="<?php echo esc_attr( $sawerna_hp_id ); ?>">
	<div class="sawerna-hp__wrap">
		<?php
		get_template_part(
			'template-parts/home/head',
			null,
			array(
				'id'        => $sawerna_hp_id,
				'heading'   => $sawerna_hp_settings['heading'] ?? '',
				'link_text' => $sawerna_hp_settings['link_text'] ?? '',
				'link_url'  => $sawerna_hp_url,
			)
		);
		sawerna_homepage_render_products_slider( $sawerna_hp_products );
		?>
	</div>
</section>
