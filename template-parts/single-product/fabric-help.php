<?php
/**
 * "Ei leia sobivat värvi või kangast?" help under the fabric choice.
 *
 * Shown only when the product has _sawerna_fabric_banner_enabled = 1 (existing meta).
 * Replaces the fabric card built in content-single-product.php; keeps data-fabric-card="1"
 * so single-product.js can still move it after a THWEPO fabric row.
 *
 * Usage: get_template_part( 'template-parts/single-product/fabric-help', null, array( 'product' => $product ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sawerna_product_page_feature_enabled' ) || ! sawerna_product_page_feature_enabled( 'fabric_help' ) ) {
	return;
}

$product = sawerna_product_page_part_product( $args ?? array() );
if ( ! $product || ! function_exists( 'sawerna_get_fabric_banner_data' ) ) {
	return;
}

$banner = sawerna_get_fabric_banner_data( $product->get_id() );
if ( ! $banner ) {
	return;
}

$label = (string) sawerna_product_page_option( 'fabric_help_label', '' );
$label = '' !== $label ? $label : __( 'Ei leia sobivat värvi või kangast?', 'sawerna' );

// Per-product text wins; otherwise the setting.
$product_text = trim( (string) $product->get_meta( '_sawerna_fabric_banner_text', true ) );
$help_text    = '' !== $product_text ? $product_text : (string) sawerna_product_page_option( 'fabric_help_text', '' );

$use_panel = sawerna_product_page_feature_enabled( 'contact_panel' );
$link_url  = '' !== $banner['link_url'] ? $banner['link_url'] : sawerna_product_page_salons_url();
if ( ! $use_panel && '' === $link_url ) {
	return;
}
?>
<div class="sawerna-pp-fabric-help" data-fabric-card="1">
	<div class="sawerna-pp-fabric-help__media" aria-hidden="true">
		<?php
		if ( $banner['image_id'] && wp_attachment_is_image( $banner['image_id'] ) ) {
			echo wp_get_attachment_image(
				$banner['image_id'],
				'thumbnail',
				false,
				array(
					'alt'      => '',
					'loading'  => 'lazy',
					'decoding' => 'async',
				)
			);
		} elseif ( function_exists( 'sawerna_fabric_banner_default_image' ) ) {
			$default_image = sawerna_fabric_banner_default_image();
			printf(
				'<img src="%1$s" srcset="%2$s" sizes="56px" width="%3$d" height="%4$d" alt="" loading="lazy" decoding="async">',
				esc_url( $default_image['src'] ),
				esc_attr( $default_image['srcset'] ),
				(int) $default_image['width'],
				(int) $default_image['height']
			);
		}
		?>
	</div>
	<div class="sawerna-pp-fabric-help__body">
		<?php if ( $use_panel ) : ?>
			<button type="button" class="sawerna-pp-fabric-help__button" data-sawerna-contact-open="1" aria-haspopup="dialog">
				<?php echo esc_html( $label ); ?>
			</button>
		<?php else : ?>
			<a class="sawerna-pp-fabric-help__button" href="<?php echo esc_url( $link_url ); ?>"><?php echo esc_html( $label ); ?></a>
		<?php endif; ?>
		<?php if ( '' !== trim( $help_text ) ) : ?>
			<p class="sawerna-pp-fabric-help__text"><?php echo esc_html( $help_text ); ?></p>
		<?php endif; ?>
	</div>
</div>
