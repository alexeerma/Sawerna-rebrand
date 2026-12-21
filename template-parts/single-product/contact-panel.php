<?php
/**
 * Product contact panel ("Küsi toote kohta").
 *
 * Usage: get_template_part( 'template-parts/single-product/contact-panel', null, array( 'product' => $product, 'trigger' => true ) );
 * Any element with data-sawerna-contact-open="1" opens the panel (single-product-extras.js).
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'contact_panel' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product ) {
	return;
}

$contact   = sawerna_product_page_get_contact_data();
$showrooms = sawerna_product_page_get_showrooms( $product );
if ( '' === $contact['phone_href'] && '' === $contact['email'] && '' === $contact['salons_url'] ) {
	return;
}

$show_trigger = ! isset( $args['trigger'] ) || (bool) $args['trigger'];
$heading      = (string) sawerna_product_page_option( 'contact_heading', '' );
$heading      = '' !== $heading ? $heading : __( 'Kuidas saame aidata?', 'sawerna' );
$intro        = (string) sawerna_product_page_option( 'contact_text', '' );
$product_name = wp_strip_all_tags( $product->get_name() );
$image_id     = (int) $product->get_image_id();
$mail_subject = sprintf( /* translators: %s: product name. */ __( 'Küsimus – %s', 'sawerna' ), $product_name );
$mail_href    = '' !== $contact['email'] ? 'mailto:' . $contact['email'] . '?subject=' . rawurlencode( $mail_subject ) : '';
$dialog_id    = 'sawerna-pp-contact-' . $product->get_id();
?>
<div
	class="sawerna-pp-contact"
	data-sawerna-contact="1"
	data-product-name="<?php echo esc_attr( $product_name ); ?>"
	data-product-url="<?php echo esc_url( get_permalink( $product->get_id() ) ); ?>"
	data-email="<?php echo esc_attr( $contact['email'] ); ?>"
	data-attribute-labels="<?php echo esc_attr( (string) wp_json_encode( sawerna_product_page_attribute_labels( $product ) ) ); ?>"
>
	<?php if ( $show_trigger ) : ?>
 		<button type="button" class="sawerna-pp-contact__trigger" data-sawerna-contact-open="1" aria-haspopup="dialog" aria-controls="<?php echo esc_attr( $dialog_id ); ?>">
			<svg class="sawerna-pp-icon sawerna-pp-icon--phone" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6.6 3.5h2.6l1.4 4-1.9 1.3a11 11 0 0 0 6.5 6.5l1.3-1.9 4 1.4v2.6a2.1 2.1 0 0 1-2.1 2.1A15.4 15.4 0 0 1 4.5 5.6a2.1 2.1 0 0 1 2.1-2.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.5 3.5a6 6 0 0 1 6 6M14.5 7a2.5 2.5 0 0 1 2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
			<svg class="sawerna-pp-icon sawerna-pp-icon--bubble"  viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
			<span><?php esc_html_e( 'Küsi toote kohta', 'sawerna' ); ?></span>
		</button>
	<?php endif; ?>

	<dialog class="sawerna-pp-contact__dialog" id="<?php echo esc_attr( $dialog_id ); ?>" aria-labelledby="<?php echo esc_attr( $dialog_id ); ?>-title" data-sawerna-contact-dialog="1">
		<div class="sawerna-pp-contact__panel">
			<div class="sawerna-pp-contact__head">
				<h2 class="sawerna-pp-contact__title" id="<?php echo esc_attr( $dialog_id ); ?>-title"><?php echo esc_html( $heading ); ?></h2>
				<button type="button" class="sawerna-pp-contact__close" data-sawerna-contact-close="1" aria-label="<?php esc_attr_e( 'Sulge', 'sawerna' ); ?>">×</button>
			</div>

			<div class="sawerna-pp-contact__body">
				<div class="sawerna-pp-contact__model">
					<?php
					if ( $image_id ) {
						echo wp_get_attachment_image(
							$image_id,
							'thumbnail',
							false,
							array(
								'class'    => 'sawerna-pp-contact__thumb',
								'alt'      => '',
								'loading'  => 'lazy',
								'decoding' => 'async',
							)
						);
					}
					?>
					<div class="sawerna-pp-contact__model-copy">
						<strong><?php echo esc_html( $product_name ); ?></strong>
						<span class="sawerna-pp-contact__choices" data-sawerna-contact-choices="1"></span>
					</div>
				</div>

				<?php if ( '' !== trim( $intro ) ) : ?>
					<p class="sawerna-pp-contact__intro"><?php echo esc_html( $intro ); ?></p>
				<?php endif; ?>

				<ul class="sawerna-pp-contact__list">
					<?php if ( '' !== $contact['phone_href'] ) : ?>
						<li>
							<a class="sawerna-pp-contact__row" href="<?php echo esc_url( 'tel:' . $contact['phone_href'] ); ?>">
								<svg class="sawerna-pp-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6.6 3.5h2.6l1.4 4-1.9 1.3a11 11 0 0 0 6.5 6.5l1.3-1.9 4 1.4v2.6a2.1 2.1 0 0 1-2.1 2.1A15.4 15.4 0 0 1 4.5 5.6a2.1 2.1 0 0 1 2.1-2.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
								<span class="sawerna-pp-contact__row-copy">
									<strong><?php esc_html_e( 'Helista meile', 'sawerna' ); ?></strong>
									<small><?php echo esc_html( trim( $contact['phone'] . ( '' !== $contact['hours'] ? ' · ' . $contact['hours'] : '' ) ) ); ?></small>
								</span>
							</a>
						</li>
					<?php endif; ?>

					<?php if ( '' !== $mail_href ) : ?>
						<li>
							<a class="sawerna-pp-contact__row" href="<?php echo esc_url( $mail_href ); ?>" data-sawerna-contact-mail="1">
								<svg class="sawerna-pp-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m4 6.5 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
								<span class="sawerna-pp-contact__row-copy">
									<strong><?php esc_html_e( 'Kirjuta meile', 'sawerna' ); ?></strong>
									<small><?php echo esc_html( $contact['email'] ); ?></small>
								</span>
							</a>
						</li>
					<?php endif; ?>

					<?php if ( '' !== $contact['salons_url'] ) : ?>
						<li>
							<a class="sawerna-pp-contact__row" href="<?php echo esc_url( $contact['salons_url'] ); ?>">
								<svg class="sawerna-pp-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
								<span class="sawerna-pp-contact__row-copy">
									<strong><?php esc_html_e( 'Vaata salonge', 'sawerna' ); ?></strong>
									<small><?php esc_html_e( 'Aadressid ja lahtiolekuajad', 'sawerna' ); ?></small>
								</span>
								<span class="sawerna-pp-contact__row-arrow" aria-hidden="true">→</span>
							</a>
						</li>
					<?php endif; ?>
				</ul>

				<?php if ( ! empty( $showrooms ) ) : ?>
					<div class="sawerna-pp-contact__showrooms">
						<h3 class="sawerna-pp-contact__subtitle"><?php esc_html_e( 'Vaata toodet salongis', 'sawerna' ); ?></h3>
						<ul>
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
					</div>
				<?php endif; ?>
			</div>
		</div>
	</dialog>
</div>
