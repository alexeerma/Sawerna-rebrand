<?php
/**
 * Same-model colour products as an option row ("Kangas ja värv"): photo, colour name and fabric code.
 *
 * Data: _sawerna_color_products (Seotud tooted tab) + each product's _sawerna_color_label.
 * Renders nothing when fewer than two products are linked. Links keep the chosen corner (single-product-design.js).
 *
 * Usage: get_template_part( 'template-parts/single-product/color-products', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_color_products' ) || ! sawerna_product_page_feature_enabled( 'color_products' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
$items   = $product ? sawerna_product_page_color_products( $product ) : array();
if ( empty( $items ) ) {
	return;
}

$current = array();
foreach ( $items as $item ) {
	if ( $item['current'] ) {
		$current = $item;
	}
}
$title   = sawerna_product_page_text( 'color_row_title', __( 'Kangas ja värv', 'sawerna' ) );
$row_id  = 'sawerna-pp-colors-' . $product->get_id();
$summary = $current ? trim( $current['name'] . ( '' !== $current['code'] ? ' · ' . $current['code'] : '' ) ) : '';
?>
<div class="sawerna-pp-colors" data-sawerna-color-products="1" role="group" aria-labelledby="<?php echo esc_attr( $row_id ); ?>-title">
	<div class="sawerna-pp-colors__head">
		<span class="sawerna-pp-colors__title" id="<?php echo esc_attr( $row_id ); ?>-title"><?php echo esc_html( $title ); ?></span>
		<?php if ( '' !== $summary ) : ?>
			<span class="sawerna-pp-colors__current"><?php echo esc_html( $summary ); ?></span>
		<?php endif; ?>
	</div>
	<ul class="sawerna-pp-colors__tiles" style="<?php echo esc_attr( '--sawerna-tiles:' . min( 4, count( $items ) ) ); ?>">
		<?php foreach ( $items as $item ) : ?>
			<?php $accessible = trim( $item['name'] . ( '' !== $item['code'] ? ' · ' . $item['code'] : '' ) ); ?>
			<li>
				<a
					class="sawerna-pp-colors__tile"
					href="<?php echo esc_url( $item['url'] ); ?>"
					data-sawerna-color-link="1"
					aria-label="<?php echo esc_attr( $accessible ); ?>"
					<?php echo $item['current'] ? 'aria-current="page"' : ''; ?>
				>
					<span class="sawerna-pp-colors__media">
						<?php
						if ( $item['image_id'] ) {
							echo wp_get_attachment_image(
								$item['image_id'],
								'woocommerce_thumbnail',
								false,
								array(
									'alt'      => '',
									'loading'  => 'lazy',
									'decoding' => 'async',
									'sizes'    => '146px',
								)
							);
						}
						?>
					</span>
					<span class="sawerna-pp-colors__name"><?php echo esc_html( $item['name'] ); ?></span>
					<?php if ( '' !== $item['code'] ) : ?>
						<span class="sawerna-pp-colors__code"><?php echo esc_html( $item['code'] ); ?></span>
					<?php endif; ?>
				</a>
			</li>
		<?php endforeach; ?>
	</ul>
</div>
