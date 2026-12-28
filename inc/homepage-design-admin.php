<?php
/**
 * "Lehe valikud → Avaleht": fields of the new homepage design (toggle, slider autoplay, section order/visibility,
 * categories, "Sawerna valik", factory story, showrooms). Rendered inside the existing homepage options form and
 * saved by sawerna_homepage_handle_admin_save() (nonce + manage_options) into the sawerna-core setting
 * SAWERNA_HOME_DESIGN_OPTION, sanitized by sawerna_home_design_sanitize().
 *
 * @package Sawerna
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Field name inside the setting array.
 *
 * @param string ...$path Keys.
 * @return string
 */
function sawerna_home_design_admin_name( ...$path ) {
	return 'sawerna_home_design[' . implode( '][', array_map( 'strval', $path ) ) . ']';
}

/**
 * Text input row.
 *
 * @param string $id    Field id.
 * @param string $name  Field name.
 * @param string $label Label.
 * @param string $value Value.
 * @param string $type  Input type.
 * @param string $hint  Optional hint.
 * @return void
 */
function sawerna_home_design_admin_input( $id, $name, $label, $value, $type = 'text', $hint = '' ) {
	?>
	<p class="sawerna-home-options__field">
		<label for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></label>
		<input id="<?php echo esc_attr( $id ); ?>" class="regular-text widefat" type="<?php echo esc_attr( $type ); ?>" name="<?php echo esc_attr( $name ); ?>" value="<?php echo esc_attr( (string) $value ); ?>">
		<?php if ( '' !== $hint ) : ?>
			<span class="sawerna-home-options__hint"><?php echo esc_html( $hint ); ?></span>
		<?php endif; ?>
	</p>
	<?php
}

/**
 * Textarea row.
 *
 * @param string $id    Field id.
 * @param string $name  Field name.
 * @param string $label Label.
 * @param string $value Value.
 * @return void
 */
function sawerna_home_design_admin_textarea( $id, $name, $label, $value ) {
	?>
	<p class="sawerna-home-options__field">
		<label for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></label>
		<textarea id="<?php echo esc_attr( $id ); ?>" class="widefat" rows="4" name="<?php echo esc_attr( $name ); ?>"><?php echo esc_textarea( (string) $value ); ?></textarea>
	</p>
	<?php
}

/**
 * Whether the new design is switched on in the stored settings (what the admin form shows).
 *
 * @return bool
 */
function sawerna_home_design_admin_is_new() {
	return function_exists( 'sawerna_home_design_get_options' ) && ! empty( sawerna_home_design_get_options()['enabled'] );
}

/**
 * Evaluate a visibility condition against the stored settings (same grammar as assets/js/home-design-admin.js).
 * Space separated = any of; "a+b" = all of. Tokens: 1, 0, new:<section>, old:<section>, picks-empty, tiles-empty.
 *
 * @param string $expression Condition.
 * @return bool
 */
function sawerna_home_design_admin_condition( $expression ) {
	$options = function_exists( 'sawerna_home_design_get_options' ) ? sawerna_home_design_get_options() : array();
	$token   = static function ( $token ) use ( $options ) {
		if ( '1' === $token ) {
			return true;
		}
		if ( 0 === strpos( $token, 'new:' ) ) {
			$key = substr( $token, 4 );
			return 'blog' === $key ? ! empty( $options['blog'] ) : ! empty( $options['visible'][ $key ] );
		}
		if ( 0 === strpos( $token, 'old:' ) ) {
			return ! function_exists( 'sawerna_home_design_old_visible' ) || sawerna_home_design_old_visible( substr( $token, 4 ) );
		}
		if ( 'picks-empty' === $token ) {
			return empty( $options['picks']['product_ids'] );
		}
		if ( 'tiles-empty' === $token ) {
			return empty( $options['categories']['tiles'] );
		}
		return false;
	};

	foreach ( preg_split( '/\s+/', trim( (string) $expression ) ) as $group ) {
		$all = '' !== $group;
		foreach ( explode( '+', $group ) as $part ) {
			$all = $all && $token( $part );
		}
		if ( $all ) {
			return true;
		}
	}

	return false;
}

/**
 * Attributes that show an admin block only where its settings have an effect: $new while "Uus avalehe kujundus" is
 * on, $old while it is off. Hidden blocks stay in the form, so saving keeps their values. JS re-evaluates on change.
 *
 * @param string $new Condition in the new design.
 * @param string $old Condition in the old design.
 * @return string Escaped attribute string.
 */
function sawerna_home_design_admin_attrs( $new, $old ) {
	$visible = sawerna_home_design_admin_condition( sawerna_home_design_admin_is_new() ? $new : $old );

	return ' data-hd-new="' . esc_attr( $new ) . '" data-hd-old="' . esc_attr( $old ) . '"' . ( $visible ? '' : ' hidden' );
}

/**
 * Card: design toggle, slider autoplay, section switches (both designs) and order (new design).
 *
 * @return void
 */
function sawerna_home_design_admin_render_settings() {
	if ( ! function_exists( 'sawerna_home_design_get_options' ) ) {
		?>
		<section class="sawerna-home-options__card">
			<h2><?php esc_html_e( 'Avalehe kujundus', 'sawerna' ); ?></h2>
			<p><?php esc_html_e( 'Uue avalehe kujunduse seaded vajavad pluginat Sawerna Core. Praegu kuvatakse senine avaleht.', 'sawerna' ); ?></p>
		</section>
		<?php
		return;
	}

	$options      = sawerna_home_design_get_options();
	$sections     = sawerna_home_design_sections();
	$old_sections = sawerna_home_design_old_sections();
	$sliders      = sawerna_home_design_slider_defaults();
	$check        = static function ( $name, $id, $checked, $label ) {
		printf(
			'<input id="%1$s" type="checkbox" name="%2$s" value="1"%3$s aria-label="%4$s">',
			esc_attr( $id ),
			esc_attr( $name ),
			checked( $checked, true, false ),
			esc_attr( $label )
		);
	};
	?>
	<style>
		.sawerna-home-options__grid [hidden] { display: none !important; }
		.sawerna-hd-admin__table { margin-top: 8px; border-radius: 8px; }
		.sawerna-hd-admin__table th, .sawerna-hd-admin__table td { vertical-align: middle; }
		.sawerna-hd-admin__table .sawerna-hd-admin__col { width: 110px; text-align: center; }
		.sawerna-hd-admin__extra { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
		.sawerna-hd-admin__extra input[type="text"] { flex: 1 1 180px; min-width: 0; }
		.sawerna-hd-admin__moves { display: inline-flex; gap: 4px; }
		.sawerna-hd-admin__na { color: #8c8f94; }
		.sawerna-hd-admin__fixed { margin: 8px 0 0; color: #50575e; }
		.sawerna-home-admin__slide-head > span { display: inline-flex; gap: 10px; align-items: center; }
		.sawerna-home-admin__columns:has(> [hidden]) { grid-template-columns: 1fr; }
	</style>
	<section class="sawerna-home-options__card" id="sawerna-home-design">
		<h2><?php esc_html_e( 'Avalehe kujundus', 'sawerna' ); ?></h2>
		<p class="sawerna-home-options__field">
			<input type="hidden" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'enabled' ) ); ?>" value="0">
			<label class="sawerna-home-options__check" for="sawerna-hd-enabled">
				<input id="sawerna-hd-enabled" type="checkbox" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'enabled' ) ); ?>" value="1" <?php checked( ! empty( $options['enabled'] ) ); ?>>
				<span><?php esc_html_e( 'Uus avalehe kujundus', 'sawerna' ); ?></span>
			</label>
			<span class="sawerna-home-options__hint"><?php esc_html_e( 'Kliendi prototüübi järgi: täislaiuses slaider, tootekategooriad, Sawerna valik, tehase lugu, salongid ja lõpus blogi. Välja lülitatuna kuvatakse senine avaleht muutmata kujul. Lehel on näha ainult valitud kujunduses mõjuvad seaded; peidetud väärtused jäävad salvestamisel alles.', 'sawerna' ); ?></span>
		</p>

		<div<?php echo sawerna_home_design_admin_attrs( '1', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
			<h3><?php esc_html_e( 'Slaider', 'sawerna' ); ?></h3>
			<p class="sawerna-home-options__field">
				<label class="sawerna-home-options__check" for="sawerna-hd-autoplay">
					<input id="sawerna-hd-autoplay" type="checkbox" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'autoplay' ) ); ?>" value="1" <?php checked( ! empty( $options['autoplay'] ) ); ?>>
					<span><?php esc_html_e( 'Vaheta slaide automaatselt', 'sawerna' ); ?></span>
				</label>
				<span class="sawerna-home-options__hint"><?php esc_html_e( 'Prototüübis automaatvahetust ei ole. Sisse lülitatuna saab külastaja vahetuse peatada; „vähem liikumist“ eelistusega külastajal see ei käivitu.', 'sawerna' ); ?></span>
			</p>
			<p class="sawerna-home-options__field">
				<label for="sawerna-hd-autoplay-delay"><?php esc_html_e( 'Slaidi kestus (sekundit, 4–20)', 'sawerna' ); ?></label>
				<input id="sawerna-hd-autoplay-delay" class="small-text" type="number" min="4" max="20" step="1" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'autoplay_delay' ) ); ?>" value="<?php echo esc_attr( (string) (int) $options['autoplay_delay'] ); ?>">
			</p>
		</div>

		<h3><?php esc_html_e( 'Sektsioonid', 'sawerna' ); ?></h3>
		<p class="sawerna-home-options__hint"><?php esc_html_e( 'Linnuke näitab sektsiooni selles kujunduses („–“: kujunduses seda sektsiooni pole). Slaider on alati esimene, blogi alati viimane. Nooltega muudad uue kujunduse järjekorda; senise kujunduse järjekord on fikseeritud.', 'sawerna' ); ?></p>
		<input type="hidden" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'visible_old_form' ) ); ?>" value="1">
		<table class="widefat striped sawerna-hd-admin__table">
			<thead>
				<tr>
					<th scope="col"><?php esc_html_e( 'Sektsioon', 'sawerna' ); ?></th>
					<th scope="col" class="sawerna-hd-admin__col"><?php esc_html_e( 'Uus kujundus', 'sawerna' ); ?></th>
					<th scope="col" class="sawerna-hd-admin__col"><?php esc_html_e( 'Senine kujundus', 'sawerna' ); ?></th>
					<th scope="col"><span<?php echo sawerna_home_design_admin_attrs( '1', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>><?php esc_html_e( 'Järjekord ja pealkiri (uus kujundus)', 'sawerna' ); ?></span></th>
				</tr>
			</thead>
			<tbody data-hd-sections="1">
				<?php foreach ( $options['order'] as $key ) : ?>
					<?php
					if ( ! isset( $sections[ $key ] ) ) {
						continue;
					}
					?>
					<tr data-hd-section="<?php echo esc_attr( $key ); ?>">
						<th scope="row">
							<input type="hidden" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'order' ) ); ?>[]" value="<?php echo esc_attr( $key ); ?>">
							<?php echo esc_html( $sections[ $key ] ); ?>
						</th>
						<td class="sawerna-hd-admin__col">
							<?php
							/* translators: %s: section name. */
							$check( sawerna_home_design_admin_name( 'visible', $key ), 'sawerna-hd-visible-' . $key, ! empty( $options['visible'][ $key ] ), sprintf( __( 'Uus kujundus: %s', 'sawerna' ), $sections[ $key ] ) );
							?>
						</td>
						<td class="sawerna-hd-admin__col">
							<?php if ( isset( $old_sections[ $key ] ) ) : ?>
								<?php
								/* translators: %s: section name. */
								$check( sawerna_home_design_admin_name( 'visible_old', $key ), 'sawerna-hd-visible-old-' . $key, sawerna_home_design_old_visible( $key ), sprintf( __( 'Senine kujundus: %s', 'sawerna' ), $old_sections[ $key ] ) );
								?>
							<?php else : ?>
								<span class="sawerna-hd-admin__na" aria-label="<?php esc_attr_e( 'Senises kujunduses pole', 'sawerna' ); ?>">–</span>
							<?php endif; ?>
						</td>
						<td>
							<div class="sawerna-hd-admin__extra">
								<span class="sawerna-hd-admin__moves"<?php echo sawerna_home_design_admin_attrs( '1', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
									<button type="button" class="button-link" data-hd-section-up="1" aria-label="<?php echo esc_attr( sprintf( /* translators: %s: section name. */ __( 'Liiguta üles: %s', 'sawerna' ), $sections[ $key ] ) ); ?>">&uarr;</button>
									<button type="button" class="button-link" data-hd-section-down="1" aria-label="<?php echo esc_attr( sprintf( /* translators: %s: section name. */ __( 'Liiguta alla: %s', 'sawerna' ), $sections[ $key ] ) ); ?>">&darr;</button>
								</span>
								<?php if ( isset( $sliders[ $key ] ) ) : ?>
									<input type="text"<?php echo sawerna_home_design_admin_attrs( 'new:' . $key, '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?> aria-label="<?php echo esc_attr( sprintf( /* translators: %s: section name. */ __( '%s: pealkiri', 'sawerna' ), $sections[ $key ] ) ); ?>" placeholder="<?php esc_attr_e( 'Pealkiri', 'sawerna' ); ?>" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'sliders', $key, 'heading' ) ); ?>" value="<?php echo esc_attr( (string) $options['sliders'][ $key ]['heading'] ); ?>">
									<input type="text"<?php echo sawerna_home_design_admin_attrs( 'new:' . $key, '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?> aria-label="<?php echo esc_attr( sprintf( /* translators: %s: section name. */ __( '%s: lingi tekst', 'sawerna' ), $sections[ $key ] ) ); ?>" placeholder="<?php esc_attr_e( 'Lingi tekst', 'sawerna' ); ?>" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'sliders', $key, 'link_text' ) ); ?>" value="<?php echo esc_attr( (string) $options['sliders'][ $key ]['link_text'] ); ?>">
								<?php endif; ?>
							</div>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
			<tbody>
				<?php foreach ( array( 'recommendations', 'about', 'testimonials' ) as $key ) : ?>
					<tr>
						<th scope="row"><?php echo esc_html( $old_sections[ $key ] ); ?></th>
						<td class="sawerna-hd-admin__col"><span class="sawerna-hd-admin__na" aria-label="<?php esc_attr_e( 'Uues kujunduses pole', 'sawerna' ); ?>">–</span></td>
						<td class="sawerna-hd-admin__col">
							<?php
							/* translators: %s: section name. */
							$check( sawerna_home_design_admin_name( 'visible_old', $key ), 'sawerna-hd-visible-old-' . $key, sawerna_home_design_old_visible( $key ), sprintf( __( 'Senine kujundus: %s', 'sawerna' ), $old_sections[ $key ] ) );
							?>
						</td>
						<td></td>
					</tr>
				<?php endforeach; ?>
				<tr>
					<th scope="row"><?php echo esc_html( $old_sections['blog'] ); ?></th>
					<td class="sawerna-hd-admin__col">
						<?php $check( sawerna_home_design_admin_name( 'blog' ), 'sawerna-hd-blog', ! empty( $options['blog'] ), __( 'Uus kujundus: Nõuanded ja blogi', 'sawerna' ) ); ?>
					</td>
					<td class="sawerna-hd-admin__col">
						<?php $check( sawerna_home_design_admin_name( 'visible_old', 'blog' ), 'sawerna-hd-visible-old-blog', sawerna_home_design_old_visible( 'blog' ), __( 'Senine kujundus: Nõuanded ja blogi', 'sawerna' ) ); ?>
					</td>
					<td><?php esc_html_e( 'Alati viimane', 'sawerna' ); ?></td>
				</tr>
			</tbody>
		</table>
	</section>
	<?php
}

/**
 * One category tile row of the repeater.
 *
 * @param array<int,array{id:int,label:string,depth:int}> $choices Category choices.
 * @param array<string,mixed>                             $tile    Tile data.
 * @param int|string                                      $index   Row index.
 * @return void
 */
function sawerna_home_design_admin_render_tile( array $choices, array $tile, $index ) {
	$tile = wp_parse_args(
		$tile,
		array(
			'term_id'  => 0,
			'image_id' => 0,
			'label'    => '',
		)
	);
	$id   = 'sawerna-hd-tile-' . $index;
	?>
	<div class="sawerna-home-admin__slide" data-home-slide-item="1">
		<div class="sawerna-home-admin__slide-head">
			<h4><?php esc_html_e( 'Kategooria paan', 'sawerna' ); ?></h4>
			<span>
				<button type="button" class="button-link" data-home-item-up="1" aria-label="<?php esc_attr_e( 'Liiguta paan ettepoole', 'sawerna' ); ?>">&uarr;</button>
				<button type="button" class="button-link" data-home-item-down="1" aria-label="<?php esc_attr_e( 'Liiguta paan tahapoole', 'sawerna' ); ?>">&darr;</button>
				<button type="button" class="button-link-delete" data-home-slide-remove="1"><?php esc_html_e( 'Eemalda paan', 'sawerna' ); ?></button>
			</span>
		</div>
		<div class="sawerna-home-admin__columns">
			<div>
				<p class="sawerna-home-admin__field">
					<label for="<?php echo esc_attr( $id ); ?>-term"><?php esc_html_e( 'Kategooria', 'sawerna' ); ?></label>
					<select id="<?php echo esc_attr( $id ); ?>-term" class="widefat" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'categories', 'tiles', $index, 'term_id' ) ); ?>">
						<option value="0"><?php esc_html_e( '— vali —', 'sawerna' ); ?></option>
						<?php foreach ( $choices as $choice ) : ?>
							<option value="<?php echo esc_attr( (string) $choice['id'] ); ?>" <?php selected( (int) $tile['term_id'], (int) $choice['id'] ); ?>><?php echo esc_html( $choice['label'] ); ?></option>
						<?php endforeach; ?>
					</select>
				</p>
				<p class="sawerna-home-admin__field">
					<label for="<?php echo esc_attr( $id ); ?>-label"><?php esc_html_e( 'Nimetus (tühjaks jättes kategooria nimi)', 'sawerna' ); ?></label>
					<input id="<?php echo esc_attr( $id ); ?>-label" type="text" class="widefat" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'categories', 'tiles', $index, 'label' ) ); ?>" value="<?php echo esc_attr( (string) $tile['label'] ); ?>">
				</p>
			</div>
			<div>
				<?php sawerna_homepage_render_image_field( sawerna_home_design_admin_name( 'categories', 'tiles', $index, 'image_id' ), (int) $tile['image_id'], __( 'Pilt (tühjaks jättes kategooria pilt)', 'sawerna' ) ); ?>
			</div>
		</div>
	</div>
	<?php
}

/**
 * Cards of the new design's own sections.
 *
 * @return void
 */
function sawerna_home_design_admin_render_sections() {
	if ( ! function_exists( 'sawerna_home_design_get_options' ) ) {
		return;
	}

	$options    = sawerna_home_design_get_options();
	$categories = $options['categories'];
	$picks      = $options['picks'];
	$factory    = $options['factory'];
	$shops      = $options['shops'];
	$terms      = taxonomy_exists( 'product_cat' ) ? get_terms(
		array(
			'taxonomy'   => 'product_cat',
			'hide_empty' => false,
			'orderby'    => 'name',
			'order'      => 'ASC',
		)
	) : array();
	$choices    = sawerna_homepage_category_choices( is_array( $terms ) ? $terms : array() );
	?>
	<section class="sawerna-home-options__card"<?php echo sawerna_home_design_admin_attrs( 'new:categories', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
		<h2><?php esc_html_e( 'Uus kujundus: tootekategooriad', 'sawerna' ); ?></h2>
		<div class="sawerna-home-admin__columns">
			<?php sawerna_home_design_admin_input( 'sawerna-hd-cat-heading', sawerna_home_design_admin_name( 'categories', 'heading' ), __( 'Pealkiri', 'sawerna' ), $categories['heading'] ); ?>
			<?php sawerna_home_design_admin_input( 'sawerna-hd-cat-limit', sawerna_home_design_admin_name( 'categories', 'limit' ), __( 'Paanide arv (arvutis 6 ühes reas)', 'sawerna' ), (int) $categories['limit'], 'number' ); ?>
			<?php sawerna_home_design_admin_input( 'sawerna-hd-cat-link-text', sawerna_home_design_admin_name( 'categories', 'link_text' ), __( 'Lingi tekst', 'sawerna' ), $categories['link_text'] ); ?>
			<?php sawerna_home_design_admin_input( 'sawerna-hd-cat-link-url', sawerna_home_design_admin_name( 'categories', 'link_url' ), __( 'Lingi URL', 'sawerna' ), $categories['link_url'], 'url' ); ?>
		</div>
		<p class="sawerna-home-options__hint"><?php esc_html_e( 'Paanid avavad kategooria tooteloendi. Kui paane pole lisatud, kuvatakse plokis „Avalehe kategooriad“ valitud kategooriad (või automaatselt ülemise taseme kategooriad) koos kategooria pildiga; see plokk on siis ka nähtav.', 'sawerna' ); ?></p>
		<div id="sawerna-hd-tiles-root" class="sawerna-home-admin__slides" data-home-slides-root="1">
			<?php foreach ( array_values( (array) $categories['tiles'] ) as $index => $tile ) : ?>
				<?php sawerna_home_design_admin_render_tile( $choices, (array) $tile, $index ); ?>
			<?php endforeach; ?>
		</div>
		<p class="sawerna-home-admin__footer">
			<button type="button" class="button" data-home-slide-add="1" data-home-slides-root-target="sawerna-hd-tiles-root" data-home-template-id="sawerna-hd-tile-template"><?php esc_html_e( 'Lisa kategooria paan', 'sawerna' ); ?></button>
		</p>
		<template id="sawerna-hd-tile-template">
			<?php sawerna_home_design_admin_render_tile( $choices, array(), '__INDEX__' ); ?>
		</template>
	</section>

	<section class="sawerna-home-options__card"<?php echo sawerna_home_design_admin_attrs( 'new:picks', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
		<h2><?php esc_html_e( 'Uus kujundus: Sawerna valik', 'sawerna' ); ?></h2>
		<div class="sawerna-home-admin__columns">
			<?php sawerna_home_design_admin_input( 'sawerna-hd-picks-heading', sawerna_home_design_admin_name( 'picks', 'heading' ), __( 'Pealkiri', 'sawerna' ), $picks['heading'] ); ?>
			<?php sawerna_home_design_admin_input( 'sawerna-hd-picks-link-text', sawerna_home_design_admin_name( 'picks', 'link_text' ), __( 'Lingi tekst', 'sawerna' ), $picks['link_text'] ); ?>
		</div>
		<?php sawerna_home_design_admin_input( 'sawerna-hd-picks-link-url', sawerna_home_design_admin_name( 'picks', 'link_url' ), __( 'Lingi URL', 'sawerna' ), $picks['link_url'], 'url' ); ?>
		<div class="sawerna-home-options__field">
			<label for="sawerna-hd-picks-products"><?php esc_html_e( 'Tooted (kuni 8, arvutis 4 ühes reas)', 'sawerna' ); ?></label>
			<?php sawerna_homepage_render_product_search_field( 'sawerna-hd-picks-products', sawerna_home_design_admin_name( 'picks', 'product_ids' ), (array) $picks['product_ids'] ); ?>
			<p class="sawerna-home-options__hint"><?php esc_html_e( 'Tühjaks jättes kuvatakse ploki „Uued tooted Sawernas“ esimesed 4 toodet. Kaardid kasutavad valget tootefotot, hiirega pilt ei vahetu.', 'sawerna' ); ?></p>
		</div>
	</section>

	<section class="sawerna-home-options__card"<?php echo sawerna_home_design_admin_attrs( 'new:factory', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
		<h2><?php esc_html_e( 'Uus kujundus: tehase lugu', 'sawerna' ); ?></h2>
		<div class="sawerna-home-admin__columns">
			<div>
				<?php sawerna_homepage_render_image_field( sawerna_home_design_admin_name( 'factory', 'image_id' ), (int) $factory['image_id'], __( 'Pilt (arvutis vasakul)', 'sawerna' ) ); ?>
			</div>
			<div>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-factory-heading', sawerna_home_design_admin_name( 'factory', 'heading' ), __( 'Pealkiri', 'sawerna' ), $factory['heading'] ); ?>
				<?php sawerna_home_design_admin_textarea( 'sawerna-hd-factory-text', sawerna_home_design_admin_name( 'factory', 'text' ), __( 'Tekst', 'sawerna' ), $factory['text'] ); ?>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-factory-link-text', sawerna_home_design_admin_name( 'factory', 'link_text' ), __( 'Lingi tekst', 'sawerna' ), $factory['link_text'] ); ?>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-factory-link-url', sawerna_home_design_admin_name( 'factory', 'link_url' ), __( 'Lingi URL', 'sawerna' ), $factory['link_url'], 'url' ); ?>
				<p class="sawerna-home-options__field">
					<label class="sawerna-home-options__check" for="sawerna-hd-factory-signature">
						<input id="sawerna-hd-factory-signature" type="checkbox" name="<?php echo esc_attr( sawerna_home_design_admin_name( 'factory', 'signature' ) ); ?>" value="1" <?php checked( ! empty( $factory['signature'] ) ); ?>>
						<span><?php esc_html_e( 'Näita käekirja „Tehtud ausalt ja hingega!“', 'sawerna' ); ?></span>
					</label>
				</p>
				<?php sawerna_homepage_render_image_field( sawerna_home_design_admin_name( 'factory', 'signature_id' ), (int) $factory['signature_id'], __( 'Oma käekirja pilt (valikuline, asendab vaikimisi märgi)', 'sawerna' ) ); ?>
			</div>
		</div>
		<p class="sawerna-home-options__hint"><?php esc_html_e( 'Enne esimest salvestamist on tekstid võetud plokist „Sawernast“.', 'sawerna' ); ?></p>
	</section>

	<section class="sawerna-home-options__card"<?php echo sawerna_home_design_admin_attrs( 'new:shops', '0' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in the helper. ?>>
		<h2><?php esc_html_e( 'Uus kujundus: salongid', 'sawerna' ); ?></h2>
		<div class="sawerna-home-admin__columns">
			<div>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-shops-heading', sawerna_home_design_admin_name( 'shops', 'heading' ), __( 'Pealkiri', 'sawerna' ), $shops['heading'] ); ?>
				<?php sawerna_home_design_admin_textarea( 'sawerna-hd-shops-text', sawerna_home_design_admin_name( 'shops', 'text' ), __( 'Tekst', 'sawerna' ), $shops['text'] ); ?>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-shops-button-text', sawerna_home_design_admin_name( 'shops', 'button_text' ), __( 'Nupu tekst', 'sawerna' ), $shops['button_text'] ); ?>
				<?php sawerna_home_design_admin_input( 'sawerna-hd-shops-button-url', sawerna_home_design_admin_name( 'shops', 'button_url' ), __( 'Nupu URL', 'sawerna' ), $shops['button_url'], 'url' ); ?>
			</div>
			<div>
				<?php sawerna_homepage_render_image_field( sawerna_home_design_admin_name( 'shops', 'image_id' ), (int) $shops['image_id'], __( 'Pilt (arvutis paremal)', 'sawerna' ) ); ?>
			</div>
		</div>
	</section>

	<?php
}
