/**
 * Appearance > Menus: "Veeru pilt" media picker and the "Alariba lingid" repeater
 * (add, remove, drag to reorder) of the mega menu fields.
 *
 * Enqueued by sawerna_mega_menu_admin_assets() (sawerna-core/includes/mega-menu.php).
 * Delegated, so menu items added via AJAX work too.
 */
( function () {
	'use strict';

	var l10n = window.sawernaMegaMenuAdmin || {};

	function field( el ) {
		return el.closest( '.sawerna-mega-image' );
	}

	function setImage( wrap, id, url ) {
		var input = wrap.querySelector( '.sawerna-mega-image__input' );
		var preview = wrap.querySelector( '.sawerna-mega-image__preview' );

		input.value = id ? String( id ) : '';
		preview.textContent = '';
		if ( id && url ) {
			var img = document.createElement( 'img' );
			img.src = url;
			img.alt = '';
			preview.appendChild( img );
		}
		wrap.setAttribute( 'data-empty', id ? '0' : '1' );
		// Lets the Menus screen warn about unsaved changes.
		input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
	}

	document.addEventListener( 'click', function ( event ) {
		var choose = event.target.closest( '.sawerna-mega-image__choose' );
		var remove = event.target.closest( '.sawerna-mega-image__remove' );

		if ( remove ) {
			event.preventDefault();
			setImage( field( remove ), 0, '' );
			return;
		}

		if ( ! choose || ! window.wp || ! window.wp.media ) {
			return;
		}

		event.preventDefault();
		var wrap = field( choose );
		var frame = window.wp.media( {
			title: l10n.title || '',
			button: { text: l10n.button || '' },
			library: { type: 'image' },
			multiple: false,
		} );

		frame.on( 'select', function () {
			var attachment = frame.state().get( 'selection' ).first().toJSON();
			var sizes = attachment.sizes || {};
			var thumb = sizes.thumbnail || sizes.medium || sizes.full || {};
			setImage( wrap, attachment.id, thumb.url || attachment.url );
		} );

		frame.open();
	} );

	/* ---------- Alariba lingid repeater ---------- */

	// Row inputs are named sawerna-menu[ID][footer_links][N][field]; keep N = DOM order.
	function reindex( list ) {
		var box = list.closest( '.sawerna-mega-footer' );
		var rows = list.querySelectorAll( ':scope > .sawerna-footer-link' );
		rows.forEach( function ( row, index ) {
			row.querySelectorAll( '[data-field]' ).forEach( function ( input ) {
				input.name = input.name.replace( /\[footer_links\]\[[^\]]*\]/, '[footer_links][' + index + ']' );
			} );
		} );
		if ( box ) {
			box.setAttribute( 'data-full', rows.length >= parseInt( box.getAttribute( 'data-max' ) || '8', 10 ) ? '1' : '0' );
		}
	}

	function changed( list ) {
		reindex( list );
		var input = list.closest( '.sawerna-mega-footer' ).querySelector( 'input[type="hidden"]' );
		if ( input ) {
			input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		}
	}

	document.addEventListener( 'click', function ( event ) {
		var add = event.target.closest( '.sawerna-footer-links__add' );
		var remove = event.target.closest( '.sawerna-footer-link__remove' );

		if ( add ) {
			event.preventDefault();
			var box = add.closest( '.sawerna-mega-footer' );
			var list = box.querySelector( '.sawerna-footer-links' );
			var template = box.querySelector( 'template.sawerna-footer-link-template' );
			if ( ! list || ! template || box.getAttribute( 'data-full' ) === '1' ) {
				return;
			}
			var row = template.content.firstElementChild.cloneNode( true );
			list.appendChild( row );
			changed( list );
			row.querySelector( '.sawerna-footer-link__label' ).focus();
		} else if ( remove ) {
			event.preventDefault();
			var listEl = remove.closest( '.sawerna-footer-links' );
			remove.closest( '.sawerna-footer-link' ).remove();
			changed( listEl );
		}
	} );

	function initSortables() {
		var $ = window.jQuery;
		document.querySelectorAll( '.sawerna-footer-links' ).forEach( function ( list ) {
			reindex( list );
			if ( ! $ || ! $.fn.sortable || list.getAttribute( 'data-sortable' ) ) {
				return;
			}
			list.setAttribute( 'data-sortable', '1' );
			$( list ).sortable( {
				handle: '.sawerna-footer-link__handle',
				axis: 'y',
				items: '> .sawerna-footer-link',
				placeholder: 'sawerna-footer-link-placeholder',
				update: function () {
					changed( list );
				},
			} );
		} );
	}

	initSortables();
	// Core triggers this after "Lisa menüüsse" inserts new item markup via AJAX.
	if ( window.jQuery ) {
		window.jQuery( document ).on( 'menu-item-added', initSortables );
	}
}() );
