<?php
/**
 * Measurements block ("Mõõdud ja omadused").
 *
 * Rows from WC measurement attributes, WC dimensions as fallback. Rows bound to a variation
 * attribute (data-attribute-key) and variation dimensions update in single-product-extras.js.
 *
 * Usage: get_template_part( 'template-parts/single-product/measurements', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'measurements' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product ) {
	return;
}

$measurements = sawerna_get_single_product_measurements( $product );
if ( empty( $measurements['rows'] ) ) {
	return;
}

$block_title = (string) sawerna_product_page_option( 'measurements_title', '' );
$block_title = '' !== $block_title ? $block_title : __( 'Mõõdud ja omadused', 'sawerna' );
$block_id    = 'sawerna-pp-measurements-' . $product->get_id();
?>
<section
	class="sawerna-pp-measure"
	id="<?php echo esc_attr( $block_id ); ?>"
	aria-labelledby="<?php echo esc_attr( $block_id ); ?>-title"
	data-sawerna-measurements="1"
	<?php if ( ! empty( $measurements['variation_dims'] ) ) : ?>
		data-variation-dims="<?php echo esc_attr( (string) wp_json_encode( $measurements['variation_dims'] ) ); ?>"
	<?php endif; ?>
>
	<h2 class="sawerna-pp-measure__title" id="<?php echo esc_attr( $block_id ); ?>-title"><?php echo esc_html( $block_title ); ?></h2>
	<dl class="sawerna-pp-measure__list">
		<?php foreach ( $measurements['rows'] as $row ) : ?>
			<div
				class="sawerna-pp-measure__row"
				data-measure-key="<?php echo esc_attr( $row['key'] ); ?>"
				<?php if ( '' !== $row['attribute_key'] ) : ?>
					data-attribute-key="<?php echo esc_attr( $row['attribute_key'] ); ?>"
					data-unit="<?php echo esc_attr( $row['unit'] ); ?>"
				<?php endif; ?>
				data-all="<?php echo esc_attr( $row['all'] ); ?>"
				<?php echo '' === $row['value'] ? ' hidden' : ''; ?>
			>
				<dt><?php echo esc_html( $row['label'] ); ?></dt>
				<dd data-measure-value="1"><?php echo esc_html( $row['value'] ); ?></dd>
			</div>
		<?php endforeach; ?>
	</dl>
</section>
