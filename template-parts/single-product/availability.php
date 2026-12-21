<?php
/**
 * Availability line next to the price ("Laos · 2–5 tööpäeva", "Tellimisel · 6–8 nädalat").
 *
 * Initial text from the preselected variations; single-product-design.js swaps it per variation
 * (found_variation payload sawerna_availability) and restores it when no variation is chosen.
 *
 * Usage: get_template_part( 'template-parts/single-product/availability', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_initial_availability' ) || ! sawerna_product_page_feature_enabled( 'availability_line' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product ) {
	return;
}

$line = sawerna_product_page_initial_availability( $product );
if ( '' === $line['text'] ) {
	return;
}
?>
<p
	class="sawerna-pp-availability is-<?php echo esc_attr( $line['status'] ); ?>"
	data-sawerna-availability="1"
	data-initial="<?php echo esc_attr( (string) wp_json_encode( $line ) ); ?>"
	aria-live="polite"
>
	<span class="sawerna-pp-availability__dot" aria-hidden="true"></span>
	<span data-sawerna-availability-text="1"><?php echo esc_html( $line['text'] ); ?></span>
</p>
