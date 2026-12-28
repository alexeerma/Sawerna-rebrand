<?php
/**
 * Homepage hero slider (new design): full width, one destination per slide, crossfade. Buttons, arrow keys and
 * swipe change slides (js/home-design.js). Autoplay only when enabled in the admin, with a pause button.
 * The first slide's heading is the page H1 and its image is the LCP image (eager, fetchpriority high).
 *
 * @package Sawerna
 *
 * @var array $args { slides, autoplay, delay }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_slides = isset( $args['slides'] ) ? array_values( (array) $args['slides'] ) : array();
$sawerna_hp_count  = count( $sawerna_hp_slides );

if ( 0 === $sawerna_hp_count ) {
	echo '<h1 class="screen-reader-text">' . esc_html( get_bloginfo( 'name' ) ) . '</h1>';
	return;
}

$sawerna_hp_autoplay = ! empty( $args['autoplay'] ) && $sawerna_hp_count > 1;
$sawerna_hp_delay    = isset( $args['delay'] ) ? max( 4, (int) $args['delay'] ) : 7;
$sawerna_hp_tones    = array( 'dark', 'dark-strong', 'light' );
$sawerna_hp_arrow    = static function ( $path ) {
	return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' . esc_attr( $path ) . '"/></svg>';
};
$sawerna_hp_tone0    = isset( $sawerna_hp_slides[0]['tone'] ) && in_array( $sawerna_hp_slides[0]['tone'], $sawerna_hp_tones, true ) ? $sawerna_hp_slides[0]['tone'] : 'dark';
?>
<section class="sawerna-hp-hero" data-hp-hero="1" data-tone="<?php echo esc_attr( $sawerna_hp_tone0 ); ?>" aria-roledescription="<?php esc_attr_e( 'slaidiesitus', 'sawerna' ); ?>" aria-label="<?php esc_attr_e( 'Avalehe slaidid', 'sawerna' ); ?>"<?php echo $sawerna_hp_autoplay ? ' data-hp-autoplay="' . esc_attr( (string) ( $sawerna_hp_delay * 1000 ) ) . '"' : ''; ?>>
	<div class="sawerna-hp-hero__slides" data-hp-slides="1">
		<?php foreach ( $sawerna_hp_slides as $sawerna_hp_i => $sawerna_hp_slide ) : ?>
			<?php
			$sawerna_hp_tone   = isset( $sawerna_hp_slide['tone'] ) && in_array( $sawerna_hp_slide['tone'], $sawerna_hp_tones, true ) ? $sawerna_hp_slide['tone'] : 'dark';
			$sawerna_hp_focus  = isset( $sawerna_hp_slide['focus'] ) ? min( 100, max( 0, (int) $sawerna_hp_slide['focus'] ) ) : 50;
			$sawerna_hp_lines  = array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $sawerna_hp_slide['title'] ) ), 'strlen' ) );
			$sawerna_hp_first  = 0 === $sawerna_hp_i;
			$sawerna_hp_tag    = $sawerna_hp_first ? 'h1' : 'h2';
			$sawerna_hp_image  = ! empty( $sawerna_hp_slide['image_id'] ) ? (int) $sawerna_hp_slide['image_id'] : 0;
			$sawerna_hp_mobile = ! empty( $sawerna_hp_slide['mobile_image_id'] ) ? (int) $sawerna_hp_slide['mobile_image_id'] : 0;
			$sawerna_hp_attrs  = array(
				'class'         => 'sawerna-hp-hero__img',
				'sizes'         => '100vw',
				'loading'       => $sawerna_hp_first ? 'eager' : 'lazy',
				'fetchpriority' => $sawerna_hp_first ? 'high' : 'low',
				'decoding'      => $sawerna_hp_first ? 'auto' : 'async',
			);
			?>
			<article class="sawerna-hp-hero__slide sawerna-hp-hero__slide--<?php echo esc_attr( $sawerna_hp_tone ); ?><?php echo $sawerna_hp_first ? ' is-active' : ''; ?>" data-hp-slide="<?php echo esc_attr( (string) $sawerna_hp_i ); ?>" data-tone="<?php echo esc_attr( $sawerna_hp_tone ); ?>" aria-roledescription="<?php esc_attr_e( 'slaid', 'sawerna' ); ?>" aria-label="<?php echo esc_attr( ( $sawerna_hp_i + 1 ) . ' / ' . $sawerna_hp_count ); ?>" style="--sawerna-hp-focus: <?php echo esc_attr( (string) $sawerna_hp_focus ); ?>%"<?php echo $sawerna_hp_first ? '' : ' aria-hidden="true" inert'; ?>>
				<picture class="sawerna-hp-hero__media">
					<?php
					if ( $sawerna_hp_mobile ) {
						$sawerna_hp_srcset = wp_get_attachment_image_srcset( $sawerna_hp_mobile, 'full' );
						if ( ! $sawerna_hp_srcset ) {
							$sawerna_hp_srcset = (string) wp_get_attachment_image_url( $sawerna_hp_mobile, 'full' );
						}
						if ( $sawerna_hp_srcset ) {
							echo '<source media="(max-width: 700px)" srcset="' . esc_attr( $sawerna_hp_srcset ) . '" sizes="100vw">';
						}
					}
					if ( $sawerna_hp_image ) {
						echo wp_get_attachment_image( $sawerna_hp_image, 'full', false, $sawerna_hp_attrs );
					} elseif ( $sawerna_hp_mobile ) {
						echo wp_get_attachment_image( $sawerna_hp_mobile, 'full', false, $sawerna_hp_attrs );
					}
					?>
				</picture>
				<div class="sawerna-hp-hero__copy">
					<div class="sawerna-hp-hero__copy-inner">
						<?php if ( ! empty( $sawerna_hp_lines ) || '' !== trim( (string) $sawerna_hp_slide['text'] ) ) : ?>
							<div class="sawerna-hp-hero__words">
								<?php if ( ! empty( $sawerna_hp_lines ) ) : ?>
									<<?php echo esc_attr( $sawerna_hp_tag ); ?> class="sawerna-hp-hero__title"><?php echo implode( ' <br>', array_map( 'esc_html', $sawerna_hp_lines ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Each line escaped. ?></<?php echo esc_attr( $sawerna_hp_tag ); ?>>
								<?php endif; ?>
								<?php if ( '' !== trim( (string) $sawerna_hp_slide['text'] ) ) : ?>
									<p class="sawerna-hp-hero__text"><?php echo nl2br( esc_html( (string) $sawerna_hp_slide['text'] ) ); ?></p>
								<?php endif; ?>
							</div>
						<?php endif; ?>
						<?php if ( '' !== trim( (string) $sawerna_hp_slide['button_text'] ) && '' !== (string) $sawerna_hp_slide['button_url'] ) : ?>
							<a class="sawerna-hp-hero__cta" href="<?php echo esc_url( (string) $sawerna_hp_slide['button_url'] ); ?>"><?php echo esc_html( (string) $sawerna_hp_slide['button_text'] ); ?></a>
						<?php endif; ?>
					</div>
				</div>
			</article>
		<?php endforeach; ?>
	</div>

	<?php if ( $sawerna_hp_count > 1 ) : ?>
		<div class="sawerna-hp-hero__controls">
			<div class="sawerna-hp-hero__dots">
				<?php foreach ( $sawerna_hp_slides as $sawerna_hp_i => $sawerna_hp_slide ) : ?>
					<?php
					$sawerna_hp_name = '' !== trim( (string) $sawerna_hp_slide['button_text'] ) ? (string) $sawerna_hp_slide['button_text'] : (string) preg_replace( '/\s+/', ' ', (string) $sawerna_hp_slide['title'] );
					/* translators: 1: slide number, 2: slide button text or title. */
					$sawerna_hp_label = sprintf( __( 'Slaid %1$d: %2$s', 'sawerna' ), $sawerna_hp_i + 1, trim( $sawerna_hp_name ) );
					?>
					<button type="button" class="sawerna-hp-hero__dot" data-hp-dot="<?php echo esc_attr( (string) $sawerna_hp_i ); ?>" aria-label="<?php echo esc_attr( $sawerna_hp_label ); ?>" aria-pressed="<?php echo 0 === $sawerna_hp_i ? 'true' : 'false'; ?>"><span aria-hidden="true"></span></button>
				<?php endforeach; ?>
			</div>
			<div class="sawerna-hp-hero__arrows">
				<?php if ( $sawerna_hp_autoplay ) : ?>
					<button type="button" class="sawerna-hp-hero__arrow sawerna-hp-hero__pause" data-hp-pause="1" aria-label="<?php esc_attr_e( 'Peata slaidide automaatne vahetus', 'sawerna' ); ?>" data-label-pause="<?php esc_attr_e( 'Peata slaidide automaatne vahetus', 'sawerna' ); ?>" data-label-play="<?php esc_attr_e( 'Jätka slaidide automaatset vahetust', 'sawerna' ); ?>" hidden>
						<svg class="sawerna-hp-hero__icon-pause" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5h2.5v14H8zM13.5 5H16v14h-2.5z"/></svg>
						<svg class="sawerna-hp-hero__icon-play" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5.5v13l10.5-6.5z"/></svg>
					</button>
				<?php endif; ?>
				<button type="button" class="sawerna-hp-hero__arrow" data-hp-shift="-1" aria-label="<?php esc_attr_e( 'Eelmine slaid', 'sawerna' ); ?>"><?php echo $sawerna_hp_arrow( 'm15 5-7 7 7 7' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG. ?></button>
				<button type="button" class="sawerna-hp-hero__arrow" data-hp-shift="1" aria-label="<?php esc_attr_e( 'Järgmine slaid', 'sawerna' ); ?>"><?php echo $sawerna_hp_arrow( 'm9 5 7 7-7 7' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG. ?></button>
			</div>
		</div>
		<div class="screen-reader-text" data-hp-live="1" aria-live="polite" aria-atomic="true"></div>
	<?php endif; ?>
</section>
