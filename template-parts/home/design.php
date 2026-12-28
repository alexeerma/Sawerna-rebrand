<?php
/**
 * Homepage, new design (client prototype). Data: sawerna-core includes/homepage-design.php and the homepage
 * options of inc/homepage-template.php. Order: hero, sections in the admin order, page content, blog (always last).
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_home     = sawerna_get_homepage_options();
$sawerna_hp_design   = sawerna_home_design_get_options();
$sawerna_hp_sections = sawerna_home_design_visible_sections();
$sawerna_hp_slides   = ! empty( $sawerna_hp_home['hero_wide_slides'] ) && is_array( $sawerna_hp_home['hero_wide_slides'] ) ? array_values( $sawerna_hp_home['hero_wide_slides'] ) : array();
$sawerna_hp_tiles    = in_array( 'categories', $sawerna_hp_sections, true ) ? sawerna_home_design_category_tiles() : array();
$sawerna_hp_posts    = ! empty( $sawerna_hp_design['blog'] ) ? sawerna_get_homepage_blog_posts() : array();

// Every image of the page in one query (attachment posts + meta).
$sawerna_hp_images = array(
	(int) $sawerna_hp_design['factory']['image_id'],
	(int) $sawerna_hp_design['factory']['signature_id'],
	(int) $sawerna_hp_design['shops']['image_id'],
);
foreach ( $sawerna_hp_slides as $sawerna_hp_slide ) {
	$sawerna_hp_images[] = isset( $sawerna_hp_slide['image_id'] ) ? (int) $sawerna_hp_slide['image_id'] : 0;
	$sawerna_hp_images[] = isset( $sawerna_hp_slide['mobile_image_id'] ) ? (int) $sawerna_hp_slide['mobile_image_id'] : 0;
}
foreach ( $sawerna_hp_tiles as $sawerna_hp_tile ) {
	$sawerna_hp_images[] = (int) $sawerna_hp_tile['image_id'];
}
foreach ( $sawerna_hp_posts as $sawerna_hp_post ) {
	$sawerna_hp_images[] = (int) get_post_thumbnail_id( $sawerna_hp_post );
}
sawerna_home_design_prime_images( $sawerna_hp_images );
?>

<main id="primary" class="site-main sawerna-hp">
	<?php
	get_template_part(
		'template-parts/home/hero',
		null,
		array(
			'slides'   => $sawerna_hp_slides,
			'autoplay' => ! empty( $sawerna_hp_design['autoplay'] ),
			'delay'    => (int) $sawerna_hp_design['autoplay_delay'],
		)
	);

	foreach ( $sawerna_hp_sections as $sawerna_hp_key ) {
		switch ( $sawerna_hp_key ) {
			case 'categories':
				get_template_part(
					'template-parts/home/categories',
					null,
					array(
						'tiles'    => $sawerna_hp_tiles,
						'settings' => $sawerna_hp_design['categories'],
					)
				);
				break;
			case 'picks':
				get_template_part( 'template-parts/home/picks', null, array( 'settings' => $sawerna_hp_design['picks'] ) );
				break;
			case 'factory':
			case 'shops':
				get_template_part(
					'template-parts/home/story',
					null,
					array(
						'variant'  => $sawerna_hp_key,
						'settings' => $sawerna_hp_design[ $sawerna_hp_key ],
					)
				);
				break;
			default:
				get_template_part(
					'template-parts/home/slider',
					null,
					array(
						'key'      => $sawerna_hp_key,
						'home'     => $sawerna_hp_home,
						'settings' => $sawerna_hp_design['sliders'][ $sawerna_hp_key ],
					)
				);
		}
	}

	// Page content (the editor of the front page), before the blog so the blog stays last.
	while ( have_posts() ) :
		the_post();
		if ( '' !== trim( (string) get_the_content() ) ) :
			?>
			<section class="sawerna-hp-section sawerna-hp-content">
				<div class="sawerna-hp__wrap entry-content">
					<?php the_content(); ?>
				</div>
			</section>
			<?php
		endif;
	endwhile;

	if ( ! empty( $sawerna_hp_posts ) ) {
		get_template_part(
			'template-parts/home/blog',
			null,
			array(
				'posts' => $sawerna_hp_posts,
				'title' => (string) $sawerna_hp_home['blog_title'],
				'url'   => ! empty( $sawerna_hp_home['blog_archive_url'] ) ? (string) $sawerna_hp_home['blog_archive_url'] : '',
			)
		);
	}
	?>
</main>
