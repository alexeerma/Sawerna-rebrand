<?php
/**
 * Sale badge next to the price (floored percent of the selected variation).
 *
 * Replaces the $sale_label span in content-single-product.php. For variable products the
 * badge is rendered hidden when no single percent applies yet; JS shows it per variation.
 *
 * Usage: get_template_part( 'template-parts/single-product/sale-badge', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'sale_badge' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product || ! function_exists( 'sawerna_get_single_product_sale_badge' ) ) {
	return;
}

$badge = sawerna_get_single_product_sale_badge( $product );
if ( '' === $badge['label'] && empty( $badge['variations'] ) ) {
	return;
}
?>
<span
	class="sawerna-pp-sale-badge"
	data-sawerna-sale-badge="1"
	style="<?php echo esc_attr( '--sawerna-sale-bg:' . $badge['bg'] . ';--sawerna-sale-color:' . $badge['color'] . ';' ); ?>"
	<?php if ( ! empty( $badge['variations'] ) ) : ?>
		data-variations="<?php echo esc_attr( (string) wp_json_encode( $badge['variations'] ) ); ?>"
	<?php endif; ?>
	<?php if ( '' !== $badge['override'] ) : ?>
		data-override="<?php echo esc_attr( $badge['override'] ); ?>"
	<?php endif; ?>
	<?php echo '' === $badge['label'] ? ' hidden' : ''; ?>
><?php echo esc_html( $badge['label'] ); ?></span>
