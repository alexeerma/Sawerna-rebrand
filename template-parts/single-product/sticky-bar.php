<?php
/**
 * Mobile sticky purchase bar (≤760px). Hidden until the real add-to-cart button scrolls
 * behind the header (single-product-extras.js). Uses the same form and selection check.
 *
 * Usage: get_template_part( 'template-parts/single-product/sticky-bar', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'sticky_bar' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product || ! $product->is_purchasable() || ! $product->is_in_stock() ) {
	return;
}

$price_html = $product->get_price_html();
$has_panel  = sawerna_product_page_feature_enabled( 'contact_panel' );
?>
<div class="sawerna-pp-sticky" data-sawerna-sticky-bar="1" hidden>
	<?php if ( $has_panel ) : ?>
		<button type="button" class="sawerna-pp-sticky__contact" data-sawerna-contact-open="1" aria-haspopup="dialog" aria-label="<?php esc_attr_e( 'Küsi toote kohta', 'sawerna' ); ?>">
			<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
		</button>
	<?php endif; ?>
	<button type="button" class="sawerna-pp-sticky__buy" data-sawerna-sticky-buy="1">
		<span class="sawerna-pp-sticky__label" data-sawerna-sticky-label="1"><?php esc_html_e( 'Lisa ostukorvi', 'sawerna' ); ?></span>
		<span class="sawerna-pp-sticky__price" data-sawerna-sticky-price="1"><?php echo wp_kses_post( $price_html ); ?></span>
	</button>
</div>
