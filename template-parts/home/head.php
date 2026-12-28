<?php
/**
 * Section heading row: title on the left, optional link on the right.
 *
 * @package Sawerna
 *
 * @var array $args { id, heading, link_text, link_url }
 */

defined( 'ABSPATH' ) || exit;

$sawerna_hp_heading   = isset( $args['heading'] ) ? (string) $args['heading'] : '';
$sawerna_hp_link_text = isset( $args['link_text'] ) ? (string) $args['link_text'] : '';
$sawerna_hp_link_url  = isset( $args['link_url'] ) ? (string) $args['link_url'] : '';

if ( '' === trim( $sawerna_hp_heading ) && ( '' === $sawerna_hp_link_text || '' === $sawerna_hp_link_url ) ) {
	return;
}
?>
<div class="sawerna-hp-head">
	<?php if ( '' !== trim( $sawerna_hp_heading ) ) : ?>
		<h2 class="sawerna-hp-head__title" id="<?php echo esc_attr( (string) $args['id'] ); ?>"><?php echo esc_html( $sawerna_hp_heading ); ?></h2>
	<?php endif; ?>
	<?php if ( '' !== trim( $sawerna_hp_link_text ) && '' !== $sawerna_hp_link_url ) : ?>
		<a class="sawerna-hp-head__link" href="<?php echo esc_url( $sawerna_hp_link_url ); ?>"><?php echo esc_html( $sawerna_hp_link_text ); ?></a>
	<?php endif; ?>
</div>
