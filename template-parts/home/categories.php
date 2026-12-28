<?php
/**
 * Homepage category tiles (new design). Each photo and name opens the category's product list.
 *
 * @package Sawerna
 *
 * @var array $args { tiles, settings }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_tiles    = isset( $args['tiles'] ) ? (array) $args['tiles'] : array();
$sawerna_hp_settings = isset( $args['settings'] ) ? (array) $args['settings'] : array();

if ( empty( $sawerna_hp_tiles ) ) {
	return;
}
?>
<section class="sawerna-hp-section sawerna-hp-cats" id="kategooriad" aria-labelledby="sawerna-hp-cats-title">
	<div class="sawerna-hp__wrap">
		<?php
		get_template_part(
			'template-parts/home/head',
			null,
			array(
				'id'        => 'sawerna-hp-cats-title',
				'heading'   => $sawerna_hp_settings['heading'] ?? '',
				'link_text' => $sawerna_hp_settings['link_text'] ?? '',
				'link_url'  => $sawerna_hp_settings['link_url'] ?? '',
			)
		);
		?>
		<ul class="sawerna-hp-tiles" role="list">
			<?php foreach ( $sawerna_hp_tiles as $sawerna_hp_tile ) : ?>
				<li class="sawerna-hp-tiles__item">
					<a class="sawerna-hp-tiles__link" href="<?php echo esc_url( (string) $sawerna_hp_tile['url'] ); ?>">
						<span class="sawerna-hp-tiles__media">
							<?php
							if ( ! empty( $sawerna_hp_tile['image_id'] ) ) {
								echo wp_get_attachment_image(
									(int) $sawerna_hp_tile['image_id'],
									'sawerna-home-category',
									false,
									array(
										'class'    => 'sawerna-hp-tiles__img',
										'alt'      => '',
										'loading'  => 'lazy',
										'decoding' => 'async',
										'sizes'    => '(max-width: 560px) calc(50vw - 22px), (max-width: 1024px) calc(33vw - 32px), 200px',
									)
								);
							}
							?>
						</span>
						<h3 class="sawerna-hp-tiles__name"><?php echo esc_html( (string) $sawerna_hp_tile['name'] ); ?></h3>
					</a>
				</li>
			<?php endforeach; ?>
		</ul>
	</div>
</section>
