<?php
/**
 * "Sawerna valik" (new design): product grid with the shop card (white product photo, no hover image swap).
 *
 * @package Sawerna
 *
 * @var array $args { settings }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_settings = isset( $args['settings'] ) ? (array) $args['settings'] : array();
$sawerna_hp_products = sawerna_home_design_pick_products();

if ( empty( $sawerna_hp_products ) || ! function_exists( 'sawerna_get_product_card_html' ) ) {
	return;
}

/**
 * Prime card images in one query (sawerna-core). Keyed by product ID: do_action() unwraps a one-item list whose key
 * is 0 into the bare object, which the typed listener rejects.
 */
do_action( 'sawerna_before_product_cards', array_combine( array_map( static fn( $p ) => 'p' . $p->get_id(), $sawerna_hp_products ), $sawerna_hp_products ), 'home' );
add_filter( 'sawerna_shop_page_feature_enabled', 'sawerna_home_design_no_hover_image', 20, 2 );
?>
<section class="sawerna-hp-section sawerna-hp-picks-section" id="sawerna-valik" aria-labelledby="sawerna-hp-picks-title">
	<div class="sawerna-hp__wrap">
		<?php
		get_template_part(
			'template-parts/home/head',
			null,
			array(
				'id'        => 'sawerna-hp-picks-title',
				'heading'   => $sawerna_hp_settings['heading'] ?? '',
				'link_text' => $sawerna_hp_settings['link_text'] ?? '',
				'link_url'  => $sawerna_hp_settings['link_url'] ?? '',
			)
		);
		?>
		<div class="sawerna-hp-picks sawerna-card-grid">
			<?php foreach ( $sawerna_hp_products as $sawerna_hp_product ) : ?>
				<?php echo sawerna_get_product_card_html( $sawerna_hp_product, 'home' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the card renderer. ?>
			<?php endforeach; ?>
		</div>
	</div>
</section>
<?php
remove_filter( 'sawerna_shop_page_feature_enabled', 'sawerna_home_design_no_hover_image', 20 );
