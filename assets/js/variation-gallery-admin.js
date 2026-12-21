/**
 * "Variandi galerii" media picker on variations (product edit screen).
 *
 * Stores attachment IDs comma-separated in the hidden input _sawerna_variation_gallery[loop];
 * WooCommerce saves it with the variation (sawerna-core product-page-design.php). Variations load via
 * AJAX, so all handlers are delegated from the document.
 */
( function ( $ ) {
	'use strict';

	if ( ! $ || ! window.wp || ! window.wp.media ) {
		return;
	}

	var i18n = window.sawernaVariationGallery || {};

	function sync( $box ) {
		var ids = $box.find( '.sawerna-variation-gallery__item' ).map( function () {
			return String( $( this ).data( 'id' ) );
		} ).get();
		var $input = $box.find( '.sawerna-variation-gallery__ids' );
		if ( $input.val() !== ids.join( ',' ) ) {
			// WooCommerce marks the variation as changed on the input's change event.
			$input.val( ids.join( ',' ) ).trigger( 'change' );
		}
	}

	function item( id, url ) {
		var $li = $( '<li class="sawerna-variation-gallery__item"></li>' ).attr( 'data-id', id );
		$li.append( $( '<img alt="">' ).attr( 'src', url ) );
		$li.append( $( '<button type="button" class="sawerna-variation-gallery__remove">×</button>' ).attr( 'aria-label', i18n.remove || 'Remove' ) );
		return $li;
	}

	function sortable( $box ) {
		var $list = $box.find( '.sawerna-variation-gallery__list' );
		if ( $list.data( 'sawernaSortable' ) || ! $.fn.sortable ) {
			return;
		}
		$list.data( 'sawernaSortable', true ).sortable( {
			items: '.sawerna-variation-gallery__item',
			tolerance: 'pointer',
			update: function () {
				sync( $box );
			},
		} );
	}

	$( document ).on( 'click', '.sawerna-variation-gallery__add', function ( event ) {
		event.preventDefault();
		var $box = $( this ).closest( '[data-sawerna-variation-gallery]' );
		var frame = window.wp.media( {
			title: i18n.title || 'Gallery',
			button: { text: i18n.button || 'Add' },
			library: { type: 'image' },
			multiple: 'add',
		} );
		frame.on( 'select', function () {
			var $list = $box.find( '.sawerna-variation-gallery__list' );
			var existing = $list.find( '.sawerna-variation-gallery__item' ).map( function () {
				return String( $( this ).data( 'id' ) );
			} ).get();
			frame.state().get( 'selection' ).each( function ( attachment ) {
				var data = attachment.toJSON();
				if ( ! data.id || existing.indexOf( String( data.id ) ) !== -1 ) {
					return;
				}
				var url = data.sizes && data.sizes.thumbnail ? data.sizes.thumbnail.url : data.url;
				$list.append( item( data.id, url ) );
			} );
			sortable( $box );
			sync( $box );
		} );
		frame.open();
	} );

	$( document ).on( 'click', '.sawerna-variation-gallery__remove', function ( event ) {
		event.preventDefault();
		var $box = $( this ).closest( '[data-sawerna-variation-gallery]' );
		$( this ).closest( '.sawerna-variation-gallery__item' ).remove();
		sync( $box );
	} );

	$( document ).on( 'mouseenter focusin', '[data-sawerna-variation-gallery]', function () {
		sortable( $( this ) );
	} );
}( window.jQuery ) );
