<?php
/**
 * Service rows under the price: delivery text (setting) and installments (existing payment options).
 *
 * Usage: get_template_part( 'template-parts/single-product/service-rows', null, array( 'product' => $product, 'payment_options' => array(), 'transport_target' => '' ) );
 * The installment row keeps data-payment-summary-* / data-payment-drawer-open so single-product.js
 * updates the amount and opens the existing payment drawer.
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'service_rows' ) ) {
	return;
}

$delivery_text    = trim( (string) sawerna_product_page_option( 'delivery_row_text', '' ) );
$payment_options  = isset( $args['payment_options'] ) && is_array( $args['payment_options'] ) ? $args['payment_options'] : array();
$payment          = ! empty( $payment_options ) && is_array( $payment_options[0] ) ? $payment_options[0] : array();
$transport_target = isset( $args['transport_target'] ) ? (string) $args['transport_target'] : '';

if ( '' === $delivery_text && empty( $payment['title'] ) && empty( $payment['detail'] ) ) {
	return;
}

$chevron = '<svg class="sawerna-pp-service__chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="m6 3.5 4.5 4.5L6 12.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
?>
<div class="sawerna-pp-service">
	<?php if ( '' !== $delivery_text ) : ?>
		<?php if ( '' !== $transport_target ) : ?>
			<a class="sawerna-pp-service__row" href="#<?php echo esc_attr( $transport_target ); ?>" data-sawerna-open-details="<?php echo esc_attr( $transport_target ); ?>">
		<?php else : ?>
			<div class="sawerna-pp-service__row">
		<?php endif; ?>
			<svg class="sawerna-pp-service__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="6.5" cy="17" r="1.7" fill="#fff" stroke="currentColor" stroke-width="1.5"/><circle cx="17" cy="17" r="1.7" fill="#fff" stroke="currentColor" stroke-width="1.5"/></svg>
			<span class="sawerna-pp-service__text"><?php echo esc_html( $delivery_text ); ?></span>
			<?php echo '' !== $transport_target ? $chevron : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>
		<?php echo '' !== $transport_target ? '</a>' : '</div>'; ?>
	<?php endif; ?>

	<?php if ( ! empty( $payment['title'] ) || ! empty( $payment['detail'] ) ) : ?>
		<button
			type="button"
			class="sawerna-pp-service__row"
			data-payment-drawer-open="1"
			aria-haspopup="dialog"
			aria-expanded="false"
			aria-controls="sawerna-payment-drawer"
		>
			<svg class="sawerna-pp-service__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3" y="5.5" width="18" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 9.5h18M6.5 15h4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
			<span class="sawerna-pp-service__text">
				<?php if ( ! empty( $payment['title'] ) ) : ?>
					<span data-payment-summary-title="1"><?php echo esc_html( $payment['title'] ); ?></span>
				<?php endif; ?>
				<?php if ( ! empty( $payment['detail'] ) ) : ?>
					<span class="sawerna-pp-service__muted" data-payment-summary-detail="1"><?php echo esc_html( $payment['detail'] ); ?></span>
				<?php endif; ?>
			</span>
			<?php echo $chevron; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>
		</button>
	<?php endif; ?>
</div>
