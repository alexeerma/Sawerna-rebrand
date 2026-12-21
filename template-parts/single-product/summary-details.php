<?php
/**
 * Collapsible rows in the buy column: jump to "Mõõdud ja omadused", the remaining product tabs
 * (transport, fabric, additional info, custom tabs, reviews) and "Salongid" (showrooms of the product).
 *
 * Usage: get_template_part( 'template-parts/single-product/summary-details', null, array( 'product' => $product, 'tabs' => $tabs, 'facts_target' => 'id' ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

$product      = sawerna_product_page_part_product( $args ?? array() );
$tabs         = isset( $args['tabs'] ) && is_array( $args['tabs'] ) ? $args['tabs'] : array();
$facts_target = isset( $args['facts_target'] ) ? (string) $args['facts_target'] : '';
if ( ! $product ) {
	return;
}

$showrooms = function_exists( 'sawerna_product_page_get_showrooms' ) ? sawerna_product_page_get_showrooms( $product ) : array();
if ( empty( $tabs ) && empty( $showrooms ) && '' === $facts_target ) {
	return;
}
$facts_title = sawerna_product_page_text( 'measurements_title', __( 'Mõõdud ja omadused', 'sawerna' ) );
?>
<div class="sawerna-pp-details__list sawerna-pp-summary-details">
	<?php if ( '' !== $facts_target ) : ?>
		<a class="sawerna-pp-summary-details__jump" href="#<?php echo esc_attr( $facts_target ); ?>" data-sawerna-jump="<?php echo esc_attr( $facts_target ); ?>">
			<span><?php echo esc_html( $facts_title ); ?></span>
			<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="m3.5 6 4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
		</a>
	<?php endif; ?>

	<?php foreach ( $tabs as $product_tab ) : ?>
		<details class="sawerna-pp-details__item" id="tab-panel-<?php echo esc_attr( $product_tab['key'] ); ?>" data-details-key="<?php echo esc_attr( $product_tab['key'] ); ?>">
			<summary class="sawerna-pp-details__summary">
				<span><?php echo esc_html( $product_tab['title'] ); ?></span>
				<span class="sawerna-single-product__accordion-icon" aria-hidden="true"></span>
			</summary>
			<div class="sawerna-pp-details__content">
				<?php
				if ( 'reviews' === $product_tab['key'] ) {
					// WooCommerce review markup (forms, nonces); trusted output that wp_kses_post() would break.
					echo $product_tab['content']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				} else {
					echo wp_kses_post( $product_tab['content'] );
				}
				?>
			</div>
		</details>
	<?php endforeach; ?>

	<?php if ( ! empty( $showrooms ) ) : ?>
		<details class="sawerna-pp-details__item" id="tab-panel-showrooms-<?php echo esc_attr( (string) $product->get_id() ); ?>" data-details-key="showrooms">
			<summary class="sawerna-pp-details__summary">
				<span><?php esc_html_e( 'Salongid', 'sawerna' ); ?></span>
				<span class="sawerna-single-product__accordion-icon" aria-hidden="true"></span>
			</summary>
			<div class="sawerna-pp-details__content">
				<p><?php esc_html_e( 'Seda toodet näed salongis:', 'sawerna' ); ?></p>
				<ul class="sawerna-pp-summary-details__rooms">
					<?php foreach ( $showrooms as $showroom ) : ?>
						<li>
							<strong><?php echo esc_html( $showroom['title'] ); ?></strong>
							<?php if ( '' !== $showroom['address'] ) : ?>
								<span><?php echo esc_html( $showroom['address'] ); ?></span>
							<?php endif; ?>
							<?php if ( '' !== $showroom['hours'] ) : ?>
								<span><?php echo esc_html( $showroom['hours'] ); ?></span>
							<?php endif; ?>
						</li>
					<?php endforeach; ?>
				</ul>
				<?php $salons_url = function_exists( 'sawerna_product_page_salons_url' ) ? sawerna_product_page_salons_url() : ''; ?>
				<?php if ( '' !== $salons_url ) : ?>
					<p><a href="<?php echo esc_url( $salons_url ); ?>"><?php esc_html_e( 'Vaata salonge ja lahtiolekuaegu', 'sawerna' ); ?></a></p>
				<?php endif; ?>
			</div>
		</details>
	<?php endif; ?>
</div>
