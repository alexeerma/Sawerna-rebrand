<?php
/**
 * The template for displaying all pages
 *
 * This is the template that displays all pages by default.
 * Please note that this is the WordPress construct of pages
 * and that other 'pages' on your WordPress site may use a
 * different template.
 *
 * @link https://developer.wordpress.org/themes/basics/template-hierarchy/
 *
 * @package Sawerna
 */

defined( 'ABSPATH' ) || exit;

get_header();

// Elementor pages ("Default" template): Elementor owns the full content width between header and footer.
$sawerna_is_elementor = function_exists( 'sawerna_is_elementor_page' ) && sawerna_is_elementor_page();
?>

	<main id="primary" class="site-main sawerna-page<?php echo $sawerna_is_elementor ? ' sawerna-page--elementor' : ''; ?>">
		<div class="sawerna-page__container">

		<?php
		while ( have_posts() ) :
			the_post();

			?>
			<article id="post-<?php the_ID(); ?>" <?php post_class( 'sawerna-page__article' ); ?>>
				

				<div class="sawerna-page__content entry-content">
					<?php
					the_content();

					wp_link_pages(
						array(
							'before' => '<div class="page-links">' . esc_html__( 'Lehed:', 'sawerna' ),
							'after'  => '</div>',
						)
					);
					?>
				</div>
			</article>
			<?php

			// If comments are open or we have at least one comment, load up the comment template.
			if ( comments_open() || get_comments_number() ) :
				comments_template();
			endif;

		endwhile; // End of the loop.
		?>
		</div>

	</main><!-- #main -->

<?php
get_footer();
