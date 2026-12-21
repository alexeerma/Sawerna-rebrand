<?php
/**
 * Long description "story" layout: description on the left, fact sheet ("Mõõdud ja omadused") and a
 * product photo on the right, "Tagasi toote juurde" links back to the buy box.
 *
 * Fact sheet rows: measurement rows (same markup/data as measurements.php, so single-product-extras.js
 * updates them), the chosen value of every variation attribute and the SKU (single-product-design.js).
 * The block carries data-sawerna-measurements only when it has measurement rows.
 *
 * Usage: get_template_part( 'template-parts/single-product/story', null, array( 'product' => $product, 'tab' => $tab, 'back_target' => 'id' ) );
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

$product = sawerna_product_page_part_product( $args ?? array() );
$tab     = isset( $args['tab'] ) && is_array( $args['tab'] ) ? $args['tab'] : array();
if ( ! $product || empty( $tab ) || ! function_exists( 'sawerna_product_page_fact_choice_rows' ) ) {
	return;
}

$pid          = $product->get_id();
$back_target  = isset( $args['back_target'] ) ? (string) $args['back_target'] : '';
$story_title  = sawerna_product_page_text( 'story_title', __( 'Tootekirjeldus', 'sawerna' ) );
$back_label   = sawerna_product_page_text( 'back_label', __( 'Tagasi toote juurde', 'sawerna' ) );
$facts_title  = sawerna_product_page_text( 'measurements_title', __( 'Mõõdud ja omadused', 'sawerna' ) );
$measurements = sawerna_product_page_feature_enabled( 'measurements' ) ? sawerna_get_single_product_measurements( $product ) : array( 'rows' => array(), 'variation_dims' => array() );
$measure_rows = ! empty( $measurements['rows'] ) ? $measurements['rows'] : array();
$measure_keys = array_filter( wp_list_pluck( $measure_rows, 'attribute_key' ) );
$choice_rows  = array_values(
	array_filter(
		sawerna_product_page_fact_choice_rows( $product ),
		static function ( $row ) use ( $measure_keys ) {
			return ! in_array( 'attribute_' . $row['key'], $measure_keys, true );
		}
	)
);
$attr_rows    = sawerna_product_page_fact_attribute_rows( $product, array_column( $measure_rows, 'key' ) );
$required     = function_exists( 'sawerna_single_product_get_required_choice_attributes' ) ? sawerna_single_product_get_required_choice_attributes() : array();
$sku          = $product->is_type( 'variable' ) ? '' : trim( (string) $product->get_sku() );
$show_sku     = '' !== $sku || $product->is_type( 'variable' );
$has_facts    = ! empty( $measure_rows ) || ! empty( $choice_rows ) || ! empty( $attr_rows ) || '' !== $sku;
$image_id     = sawerna_product_page_story_image_id( $product );
$facts_id     = 'sawerna-pp-facts-' . $pid;
$has_contact  = sawerna_product_page_feature_enabled( 'contact_panel' );
$heading_id   = 'sawerna-pp-story-' . $pid . '-title';
?>
<section class="sawerna-pp-story" id="sawerna-pp-story-<?php echo esc_attr( (string) $pid ); ?>" aria-labelledby="<?php echo esc_attr( $heading_id ); ?>" tabindex="-1" data-product-details="1" data-sawerna-story="1">
	<div class="sawerna-pp-story__nav">
		<h2 class="sawerna-pp-story__title" id="<?php echo esc_attr( $heading_id ); ?>"><?php echo esc_html( $story_title ); ?></h2>
		<?php if ( '' !== $back_target ) : ?>
			<a class="sawerna-pp-story__back-link" href="#<?php echo esc_attr( $back_target ); ?>" data-sawerna-jump="<?php echo esc_attr( $back_target ); ?>"><?php echo esc_html( $back_label ); ?></a>
		<?php endif; ?>
	</div>

	<div class="sawerna-pp-story__layout<?php echo $has_facts || $image_id ? '' : ' is-single'; ?>">
		<article class="sawerna-pp-story__copy sawerna-pp-details__description" id="tab-panel-<?php echo esc_attr( $tab['key'] ); ?>">
			<?php if ( ! preg_match( '/^\s*(<div[^>]*>\s*)*<h[1-3][\s>]/i', (string) $tab['content'] ) ) : ?>
				<h2 class="sawerna-pp-story__product"><?php echo esc_html( wp_strip_all_tags( $product->get_name() ) ); ?></h2>
			<?php endif; ?>
			<div class="sawerna-pp-details__content">
				<?php echo wp_kses_post( $tab['content'] ); ?>
			</div>
		</article>

		<?php if ( $has_facts || $image_id ) : ?>
			<aside class="sawerna-pp-story__aside">
				<?php if ( $has_facts ) : ?>
					<div
						class="sawerna-pp-facts"
						id="<?php echo esc_attr( $facts_id ); ?>"
						tabindex="-1"
						data-sawerna-facts="1"
						<?php if ( ! empty( $measure_rows ) ) : ?>
							data-sawerna-measurements="1"
						<?php endif; ?>
						<?php if ( ! empty( $measurements['variation_dims'] ) ) : ?>
							data-variation-dims="<?php echo esc_attr( (string) wp_json_encode( $measurements['variation_dims'] ) ); ?>"
						<?php endif; ?>
					>
						<h3 class="sawerna-pp-facts__title"><?php echo esc_html( $facts_title ); ?></h3>
						<dl class="sawerna-pp-facts__list">
							<?php foreach ( $measure_rows as $row ) : ?>
								<div
									class="sawerna-pp-facts__row sawerna-pp-measure__row"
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
							<?php foreach ( $choice_rows as $row ) : ?>
								<?php $is_required = in_array( $row['key'], $required, true ); ?>
								<div class="sawerna-pp-facts__row" data-fact-key="<?php echo esc_attr( $row['key'] ); ?>"<?php echo ! $is_required && '' === $row['value'] ? ' hidden' : ''; ?><?php echo $is_required ? ' data-fact-required="1"' : ''; ?>>
									<dt><?php echo esc_html( $row['label'] ); ?></dt>
									<dd data-fact-value="1"><?php echo esc_html( '' !== $row['value'] ? $row['value'] : ( $is_required ? __( 'Valimata', 'sawerna' ) : '' ) ); ?></dd>
								</div>
							<?php endforeach; ?>
							<?php foreach ( $attr_rows as $row ) : ?>
								<div class="sawerna-pp-facts__row" data-fact-attribute="<?php echo esc_attr( $row['key'] ); ?>">
									<dt><?php echo esc_html( $row['label'] ); ?></dt>
									<dd><?php echo esc_html( $row['value'] ); ?></dd>
								</div>
							<?php endforeach; ?>
							<?php if ( $show_sku ) : ?>
								<div class="sawerna-pp-facts__row" data-fact-sku="1"<?php echo '' === $sku ? ' hidden' : ''; ?>>
									<dt><?php esc_html_e( 'Tootekood', 'sawerna' ); ?></dt>
									<dd data-fact-sku-value="1"><?php echo esc_html( $sku ); ?></dd>
								</div>
							<?php endif; ?>
						</dl>
						<?php if ( $has_contact ) : ?>
							<button type="button" class="sawerna-pp-story__link" data-sawerna-contact-open="1" aria-haspopup="dialog"><?php esc_html_e( 'Küsi toote kohta', 'sawerna' ); ?></button>
						<?php endif; ?>
					</div>
				<?php endif; ?>

				<?php if ( $image_id ) : ?>
					<figure class="sawerna-pp-story__image">
						<?php
						echo wp_get_attachment_image(
							$image_id,
							'large',
							false,
							array(
								'alt'      => esc_attr( wp_strip_all_tags( $product->get_name() ) ),
								'loading'  => 'lazy',
								'decoding' => 'async',
								'sizes'    => '(max-width: 760px) 100vw, 380px',
							)
						);
						?>
					</figure>
				<?php endif; ?>
			</aside>
		<?php endif; ?>
	</div>

	<?php if ( '' !== $back_target ) : ?>
		<a class="sawerna-pp-story__back" href="#<?php echo esc_attr( $back_target ); ?>" data-sawerna-jump="<?php echo esc_attr( $back_target ); ?>"><?php echo esc_html( $back_label ); ?></a>
	<?php endif; ?>
</section>
