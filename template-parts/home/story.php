<?php
/**
 * Image + text band (new design): "factory" (image left, green panel, text link, handwriting mark) or
 * "shops" (beige panel, outline button, image right). On phones the image comes first.
 *
 * @package Sawerna
 *
 * @var array $args { variant, settings }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_variant  = isset( $args['variant'] ) && 'shops' === $args['variant'] ? 'shops' : 'factory';
$sawerna_hp_settings = isset( $args['settings'] ) ? (array) $args['settings'] : array();
$sawerna_hp_heading  = trim( (string) ( $sawerna_hp_settings['heading'] ?? '' ) );
$sawerna_hp_text     = trim( (string) ( $sawerna_hp_settings['text'] ?? '' ) );
$sawerna_hp_image    = (int) ( $sawerna_hp_settings['image_id'] ?? 0 );
$sawerna_hp_cta_text = trim( (string) ( 'shops' === $sawerna_hp_variant ? ( $sawerna_hp_settings['button_text'] ?? '' ) : ( $sawerna_hp_settings['link_text'] ?? '' ) ) );
$sawerna_hp_cta_url  = (string) ( 'shops' === $sawerna_hp_variant ? ( $sawerna_hp_settings['button_url'] ?? '' ) : ( $sawerna_hp_settings['link_url'] ?? '' ) );
$sawerna_hp_title_id = 'sawerna-hp-' . $sawerna_hp_variant . '-title';

if ( '' === $sawerna_hp_heading && '' === $sawerna_hp_text && ! $sawerna_hp_image ) {
	return;
}
?>
<section class="sawerna-hp-section sawerna-hp-story-section"<?php echo '' !== $sawerna_hp_heading ? ' aria-labelledby="' . esc_attr( $sawerna_hp_title_id ) . '"' : ''; ?>>
	<div class="sawerna-hp__wrap">
		<div class="sawerna-hp-story sawerna-hp-story--<?php echo esc_attr( $sawerna_hp_variant ); ?><?php echo $sawerna_hp_image ? '' : ' sawerna-hp-story--no-image'; ?>">
			<?php if ( $sawerna_hp_image ) : ?>
				<div class="sawerna-hp-story__media">
					<?php
					echo wp_get_attachment_image(
						$sawerna_hp_image,
						'large',
						false,
						array(
							'class'    => 'sawerna-hp-story__img',
							'loading'  => 'lazy',
							'decoding' => 'async',
							'sizes'    => '(max-width: 760px) calc(100vw - 32px), (max-width: 1264px) calc(50vw - 32px), 600px',
						)
					);
					?>
				</div>
			<?php endif; ?>
			<div class="sawerna-hp-story__body">
				<?php if ( '' !== $sawerna_hp_heading ) : ?>
					<h2 class="sawerna-hp-story__title" id="<?php echo esc_attr( $sawerna_hp_title_id ); ?>"><?php echo esc_html( $sawerna_hp_heading ); ?></h2>
				<?php endif; ?>
				<?php if ( '' !== $sawerna_hp_text ) : ?>
					<div class="sawerna-hp-story__text"><?php echo wp_kses_post( wpautop( esc_html( $sawerna_hp_text ) ) ); ?></div>
				<?php endif; ?>
				<?php if ( '' !== $sawerna_hp_cta_text && '' !== $sawerna_hp_cta_url ) : ?>
					<a class="<?php echo 'shops' === $sawerna_hp_variant ? 'sawerna-hp-story__button' : 'sawerna-hp-story__link'; ?>" href="<?php echo esc_url( $sawerna_hp_cta_url ); ?>"><?php echo esc_html( $sawerna_hp_cta_text ); ?></a>
				<?php endif; ?>
				<?php
				if ( 'factory' === $sawerna_hp_variant && ! empty( $sawerna_hp_settings['signature'] ) ) {
					$sawerna_hp_signature = (int) ( $sawerna_hp_settings['signature_id'] ?? 0 );
					if ( $sawerna_hp_signature ) {
						echo wp_get_attachment_image(
							$sawerna_hp_signature,
							'medium',
							false,
							array(
								'class'    => 'sawerna-hp-story__mark',
								'loading'  => 'lazy',
								'decoding' => 'async',
							)
						);
					} elseif ( function_exists( 'sawerna_get_svg_inline' ) ) {
						echo '<span class="sawerna-hp-story__mark" role="img" aria-label="' . esc_attr__( 'Tehtud ausalt ja hingega!', 'sawerna' ) . '">' . sawerna_get_svg_inline( 'Asset 24.svg' ) . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Theme SVG file, cleaned by sawerna_get_svg_inline().
					}
				}
				?>
			</div>
		</div>
	</div>
</section>
