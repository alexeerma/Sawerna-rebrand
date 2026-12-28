<?php
/**
 * "Nõuanded ja blogi" (new design, always the last section): latest three posts. Title and archive link from
 * "Lehe valikud → Avaleht → Nõuanded ja blogi".
 *
 * @package Sawerna
 *
 * @var array $args { posts, title, url }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_posts = isset( $args['posts'] ) ? (array) $args['posts'] : array();
if ( empty( $sawerna_hp_posts ) ) {
	return;
}
?>
<section class="sawerna-hp-section sawerna-hp-blog" aria-labelledby="sawerna-hp-blog-title">
	<div class="sawerna-hp__wrap">
		<?php
		get_template_part(
			'template-parts/home/head',
			null,
			array(
				'id'        => 'sawerna-hp-blog-title',
				'heading'   => isset( $args['title'] ) ? (string) $args['title'] : '',
				'link_text' => __( 'Kuva kõik artiklid', 'sawerna' ),
				'link_url'  => isset( $args['url'] ) ? (string) $args['url'] : '',
			)
		);
		?>
		<ul class="sawerna-hp-blog__grid" role="list">
			<?php foreach ( $sawerna_hp_posts as $sawerna_hp_post ) : ?>
				<?php
				$sawerna_hp_link    = (string) get_permalink( $sawerna_hp_post );
				$sawerna_hp_title   = get_the_title( $sawerna_hp_post );
				$sawerna_hp_excerpt = wp_trim_words( wp_strip_all_tags( has_excerpt( $sawerna_hp_post ) ? $sawerna_hp_post->post_excerpt : strip_shortcodes( $sawerna_hp_post->post_content ) ), 18, '…' );
				$sawerna_hp_thumb   = get_the_post_thumbnail(
					$sawerna_hp_post,
					'large',
					array(
						'class'    => 'sawerna-hp-blog__img',
						'alt'      => '',
						'loading'  => 'lazy',
						'decoding' => 'async',
						'sizes'    => '(max-width: 760px) calc(100vw - 32px), (max-width: 1264px) calc(33vw - 32px), 384px',
					)
				);
				?>
				<li class="sawerna-hp-blog__item">
					<article class="sawerna-hp-blog__card">
						<a class="sawerna-hp-blog__media" href="<?php echo esc_url( $sawerna_hp_link ); ?>" tabindex="-1" aria-hidden="true">
							<?php echo $sawerna_hp_thumb; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core attachment markup. ?>
						</a>
						<p class="sawerna-hp-blog__date"><time datetime="<?php echo esc_attr( get_the_date( 'c', $sawerna_hp_post ) ); ?>"><?php echo esc_html( get_the_date( '', $sawerna_hp_post ) ); ?></time></p>
						<h3 class="sawerna-hp-blog__title"><a href="<?php echo esc_url( $sawerna_hp_link ); ?>"><?php echo esc_html( $sawerna_hp_title ); ?></a></h3>
						<?php if ( '' !== $sawerna_hp_excerpt ) : ?>
							<p class="sawerna-hp-blog__excerpt"><?php echo esc_html( $sawerna_hp_excerpt ); ?></p>
						<?php endif; ?>
						<a class="sawerna-hp-blog__more" href="<?php echo esc_url( $sawerna_hp_link ); ?>"><?php esc_html_e( 'Loe lähemalt', 'sawerna' ); ?><span class="screen-reader-text">: <?php echo esc_html( $sawerna_hp_title ); ?></span></a>
					</article>
				</li>
			<?php endforeach; ?>
		</ul>
	</div>
</section>
