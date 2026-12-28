<?php
/**
 * Checkout payment section.
 *
 * @package WooCommerce\Templates
 * @version 11.4.0
 */

defined( 'ABSPATH' ) || exit;

if ( ! wp_doing_ajax() ) {
	do_action( 'woocommerce_review_order_before_payment' );
}
?>

<div id="payment" class="woocommerce-checkout-payment sawerna-checkout-payment">
	<div class="sawerna-checkout-payment__inner">
		<h3 class="sawerna-checkout-payment__title"><?php esc_html_e( 'Makseviisid', 'sawerna' ); ?></h3>

		<?php if ( WC()->cart && WC()->cart->needs_payment() ) : ?>
			<?php // data-preselected (WC 11.4): tells checkout.js whether the server selected a method; a loader without $has_chosen_gateway gets "yes" (old behaviour). ?>
			<ul class="wc_payment_methods payment_methods methods sawerna-checkout-payment__methods" aria-label="<?php esc_attr_e( 'Payment methods', 'woocommerce' ); ?>" data-preselected="<?php echo esc_attr( ( $has_chosen_gateway ?? true ) ? 'yes' : 'no' ); ?>">
				<?php if ( ! empty( $available_gateways ) ) : ?>
					<?php foreach ( $available_gateways as $gateway ) : ?>
						<?php wc_get_template( 'checkout/payment-method.php', array( 'gateway' => $gateway ) ); ?>
					<?php endforeach; ?>
				<?php else : ?>
					<li class="sawerna-checkout-payment__notice">
						<?php
						wc_print_notice(
							apply_filters(
								'woocommerce_no_available_payment_methods_message',
								WC()->customer->get_billing_country()
									? esc_html__( 'Sorry, it seems that there are no available payment methods. Please contact us if you require assistance or wish to make alternate arrangements.', 'woocommerce' )
									: esc_html__( 'Please fill in your details above to see available payment methods.', 'woocommerce' )
							),
							'notice'
						);
						?>
					</li>
				<?php endif; ?>
			</ul>
		<?php endif; ?>

		<div class="form-row place-order sawerna-checkout-payment__place-order">
			<noscript>
				<?php
				printf(
					/* translators: 1: opening em tag, 2: closing em tag. */
					esc_html__( 'Since your browser does not support JavaScript, or it is disabled, please ensure you click the %1$sUpdate Totals%2$s button before placing your order. You may be charged more than the amount stated above if you fail to do so.', 'woocommerce' ),
					'<em>',
					'</em>'
				);
				?>
				<br/>
				<button type="submit" class="button alt<?php echo esc_attr( wc_wp_theme_get_element_class_name( 'button' ) ? ' ' . wc_wp_theme_get_element_class_name( 'button' ) : '' ); ?>" name="woocommerce_checkout_update_totals" value="<?php esc_attr_e( 'Update totals', 'woocommerce' ); ?>"><?php esc_html_e( 'Update totals', 'woocommerce' ); ?></button>
			</noscript>

			<?php wc_get_template( 'checkout/terms.php' ); ?>

			<?php do_action( 'woocommerce_review_order_before_submit' ); ?>

			<?php
			echo wp_kses_post(
				apply_filters(
					'woocommerce_order_button_html',
					'<button type="submit" class="button alt sawerna-checkout-payment__button" name="woocommerce_checkout_place_order" id="place_order" value="' . esc_attr( $order_button_text ) . '" data-value="' . esc_attr( $order_button_text ) . '">' . esc_html( $order_button_text ) . '</button>'
				)
			);
			?>

			<?php do_action( 'woocommerce_review_order_after_submit' ); ?>
			<?php wp_nonce_field( 'woocommerce-process_checkout', 'woocommerce-process-checkout-nonce' ); ?>
		</div>
	</div>
</div>

<?php
if ( ! wp_doing_ajax() ) {
	do_action( 'woocommerce_review_order_after_payment' );
}
