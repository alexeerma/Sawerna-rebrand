/**
 * Product page design (client prototype): jump links, gallery swipe/keyboard, availability line,
 * fact sheet values, gallery note, variation gallery, colour photos in option tiles, colour product links.
 *
 * Reads the stage 1 contract: 'sawerna:selection-change' events and WooCommerce found_variation/reset_data.
 * Every part is a no-op when its markup is missing.
 */
( function () {
	'use strict';

	var config = window.sawernaProductDesign || {};
	var i18n = config.i18n || {};
	var photoAttributes = Array.isArray( config.photoAttributes ) ? config.photoAttributes : [];

	function $( selector, root ) {
		return ( root || document ).querySelector( selector );
	}

	function $$( selector, root ) {
		return Array.prototype.slice.call( ( root || document ).querySelectorAll( selector ) );
	}

	function parseJson( value, fallback ) {
		if ( ! value ) {
			return fallback;
		}
		try {
			return JSON.parse( value );
		} catch ( e ) {
			return fallback;
		}
	}

	function reducedMotion() {
		return window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	}

	function getForm() {
		return $( '.sawerna-single-product__purchase form.variations_form' );
	}

	function onVariation( found, reset ) {
		var form = getForm();
		if ( ! form || ! window.jQuery ) {
			return;
		}
		window.jQuery( form ).on( 'found_variation.sawernaDesign', function ( event, variation ) {
			found( variation || null );
		} );
		window.jQuery( form ).on( 'reset_data.sawernaDesign hide_variation.sawernaDesign', function () {
			reset();
		} );
	}

	/* Jump links: "Loe pikemat kirjeldust", "Mõõdud ja omadused", "Tagasi toote juurde". */
	function jumpTo( target ) {
		if ( ! target ) {
			return;
		}
		if ( target.tagName === 'DETAILS' ) {
			target.open = true;
		}
		if ( ! target.hasAttribute( 'tabindex' ) && target.tagName !== 'DETAILS' ) {
			target.setAttribute( 'tabindex', '-1' );
		}
		var focusable = target.tagName === 'DETAILS' ? $( 'summary', target ) : target;
		if ( focusable ) {
			focusable.focus( { preventScroll: true } );
		}
		target.scrollIntoView( { block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' } );
	}

	function initJumps() {
		document.addEventListener( 'click', function ( event ) {
			var link = event.target.closest( '[data-sawerna-jump], [data-sawerna-open-details]' );
			if ( ! link ) {
				return;
			}
			var id = link.getAttribute( 'data-sawerna-jump' ) || link.getAttribute( 'data-sawerna-open-details' );
			var target = id ? document.getElementById( id ) : null;
			if ( ! target ) {
				return;
			}
			event.preventDefault();
			jumpTo( target );
		} );
	}

	/* Gallery: swipe, arrow keys, variation gallery filter. */
	function initGallery() {
		var gallery = $( '[data-single-product-gallery="1"]' );
		var main = gallery ? $( '[data-gallery-main="1"]', gallery ) : null;
		if ( ! main ) {
			return;
		}
		var zoom = $( '[data-sawerna-zoom]', gallery );
		if ( zoom ) {
			zoom.addEventListener( 'click', function ( event ) {
				event.stopPropagation();
				main.click();
			} );
		}

		// Thumbnails are rebuilt when a variation has its own images, so always read them live.
		function visibleThumbs() {
			return $$( '[data-gallery-thumb="1"]', gallery ).filter( function ( thumb ) {
				return ! thumb.hidden;
			} );
		}

		function step( direction ) {
			var list = visibleThumbs();
			if ( list.length < 2 ) {
				return;
			}
			var current = list.findIndex( function ( thumb ) {
				return thumb.classList.contains( 'is-active' );
			} );
			var index = ( ( current < 0 ? 0 : current ) + direction + list.length ) % list.length;
			list[ index ].click();
		}

		if ( gallery.querySelector( '[data-gallery-thumbs="1"]' ) ) {
			main.setAttribute( 'tabindex', '0' );
			main.setAttribute( 'role', 'group' );
			main.setAttribute( 'aria-roledescription', 'carousel' );
			main.addEventListener( 'keydown', function ( event ) {
				if ( ( event.key === 'ArrowLeft' || event.key === 'ArrowRight' ) && visibleThumbs().length > 1 ) {
					event.preventDefault();
					step( event.key === 'ArrowLeft' ? -1 : 1 );
				} else if ( event.key === 'Enter' || event.key === ' ' ) {
					event.preventDefault();
					main.click();
				}
			} );

			var startX = 0;
			var startY = 0;
			var tracking = false;
			var swiped = false;
			main.addEventListener( 'touchstart', function ( event ) {
				if ( event.touches.length !== 1 ) {
					tracking = false;
					return;
				}
				tracking = true;
				swiped = false;
				startX = event.touches[ 0 ].clientX;
				startY = event.touches[ 0 ].clientY;
			}, { passive: true } );
			main.addEventListener( 'touchend', function ( event ) {
				if ( ! tracking || ! event.changedTouches.length ) {
					return;
				}
				tracking = false;
				var dx = event.changedTouches[ 0 ].clientX - startX;
				var dy = event.changedTouches[ 0 ].clientY - startY;
				if ( Math.abs( dx ) > 40 && Math.abs( dx ) > Math.abs( dy ) * 1.2 ) {
					swiped = true;
					step( dx < 0 ? 1 : -1 );
				}
			}, { passive: true } );
			// A swipe must not also open the lightbox.
			main.addEventListener( 'click', function ( event ) {
				if ( swiped ) {
					swiped = false;
					event.stopImmediatePropagation();
				}
			}, true );
		}

	}

	/* Text under the gallery. */
	function initGalleryNote() {
		var note = $( '[data-sawerna-gallery-note]' );
		if ( ! note ) {
			return;
		}
		var initial = note.getAttribute( 'data-initial' ) || '';
		function set( text ) {
			note.textContent = text;
			note.hidden = ! text;
		}
		onVariation( function ( variation ) {
			set( ( variation && variation.sawerna_gallery_note ) || initial );
		}, function () {
			set( initial );
		} );
	}

	/* Availability line next to the price. */
	function initAvailability() {
		var line = $( '[data-sawerna-availability]' );
		if ( ! line ) {
			return;
		}
		var text = $( '[data-sawerna-availability-text]', line );
		var initial = parseJson( line.getAttribute( 'data-initial' ), null );
		function set( data ) {
			if ( ! data || ! data.text ) {
				data = initial;
			}
			if ( ! data || ! data.text ) {
				return;
			}
			text.textContent = data.text;
			line.className = line.className.replace( /\bis-(instock|order|outofstock)\b/g, '' ).trim() + ' is-' + data.status;
		}
		onVariation( function ( variation ) {
			set( variation && variation.sawerna_availability );
		}, function () {
			set( null );
		} );
	}

	/* Fact sheet: chosen values and SKU. */
	function initFacts() {
		var facts = $( '[data-sawerna-facts]' );
		if ( ! facts ) {
			return;
		}
		var unselected = i18n.unselected || 'Valimata';
		document.addEventListener( 'sawerna:selection-change', function ( event ) {
			var selections = ( event.detail && event.detail.selections ) || {};
			$$( '[data-fact-key]', facts ).forEach( function ( row ) {
				var key = row.getAttribute( 'data-fact-key' );
				var value = selections[ key ] || '';
				var required = row.hasAttribute( 'data-fact-required' );
				var dd = $( '[data-fact-value]', row );
				if ( dd ) {
					dd.textContent = value || ( required ? unselected : '' );
				}
				row.hidden = ! value && ! required;
			} );
		} );

		var skuRow = $( '[data-fact-sku]', facts );
		var skuValue = skuRow ? $( '[data-fact-sku-value]', skuRow ) : null;
		if ( skuRow && skuValue ) {
			var initialSku = skuValue.textContent.trim();
			onVariation( function ( variation ) {
				var sku = variation && typeof variation.sku === 'string' && variation.sku.trim() ? variation.sku.trim() : initialSku;
				skuValue.textContent = sku;
				skuRow.hidden = ! sku;
			}, function () {
				skuValue.textContent = initialSku;
				skuRow.hidden = ! initialSku;
			} );
		}
	}

	/* Colour photos in option tiles: the product photo of the matching variation, shown only when
	   the options have at least two different photos (never the same photo on every tile). */
	function initOptionPhotos() {
		var form = getForm();
		if ( ! form || ! photoAttributes.length ) {
			return;
		}
		var variations = parseJson( form.getAttribute( 'data-product_variations' ), null );
		if ( ! Array.isArray( variations ) || ! variations.length ) {
			return;
		}
		var rows = $$( '[data-selector-row]' ).filter( function ( row ) {
			return photoAttributes.indexOf( row.getAttribute( 'data-attribute-key' ) ) !== -1 && ! row.hasAttribute( 'data-single-value' );
		} );
		if ( ! rows.length ) {
			return;
		}

		function currentValues() {
			var values = {};
			$$( 'select[name^="attribute_"]', form ).forEach( function ( select ) {
				if ( select.value ) {
					values[ select.name ] = select.value;
				}
			} );
			return values;
		}

		function photoFor( name, value, values ) {
			var best = null;
			var bestScore = -1;
			variations.forEach( function ( variation ) {
				var attrs = variation.attributes || {};
				if ( attrs[ name ] !== '' && attrs[ name ] !== value ) {
					return;
				}
				if ( ! variation.image || ! ( variation.image.thumb_src || variation.image.src ) ) {
					return;
				}
				var score = 0;
				Object.keys( values ).forEach( function ( key ) {
					if ( key !== name && ( attrs[ key ] === values[ key ] || attrs[ key ] === '' ) ) {
						score++;
					}
				} );
				if ( score > bestScore ) {
					bestScore = score;
					best = variation.image;
				}
			} );
			return best;
		}

		function render() {
			var values = currentValues();
			rows.forEach( function ( row ) {
				var name = 'attribute_' + row.getAttribute( 'data-attribute-key' );
				var buttons = $$( '[data-selector-option]', row );
				var photos = buttons.map( function ( button ) {
					return photoFor( name, button.getAttribute( 'data-option-value' ), values );
				} );
				var distinct = photos.filter( Boolean ).map( function ( image ) {
					return image.thumb_src || image.src;
				} ).filter( function ( src, index, list ) {
					return list.indexOf( src ) === index;
				} );
				var usePhotos = distinct.length >= 2;
				row.classList.toggle( 'has-option-photos', usePhotos );
				buttons.forEach( function ( button, index ) {
					var media = $( '.sawerna-single-product__selector-option-media', button );
					var img = media ? $( 'img.sawerna-pp-option-photo', media ) : null;
					var image = photos[ index ];
					if ( ! media ) {
						return;
					}
					if ( ! usePhotos || ! image ) {
						if ( img ) {
							img.remove();
						}
						button.classList.remove( 'has-photo' );
						return;
					}
					if ( ! img ) {
						img = document.createElement( 'img' );
						img.className = 'sawerna-pp-option-photo';
						img.alt = '';
						img.loading = 'lazy';
						img.decoding = 'async';
						media.appendChild( img );
					}
					var src = image.thumb_src || image.src;
					if ( img.getAttribute( 'src' ) !== src ) {
						img.setAttribute( 'src', src );
					}
					button.classList.add( 'has-photo' );
				} );
			} );
		}

		render();
		form.addEventListener( 'change', function () {
			window.requestAnimationFrame( render );
		} );
		document.addEventListener( 'sawerna:selection-change', render );
	}

	/* Colour product links keep the chosen required choice (e.g. the sofa corner). */
	function initColorLinks() {
		document.addEventListener( 'click', function ( event ) {
			var link = event.target.closest( '[data-sawerna-color-link]' );
			if ( ! link || link.getAttribute( 'aria-current' ) === 'page' ) {
				return;
			}
			var form = getForm();
			if ( ! form ) {
				return;
			}
			var url;
			try {
				url = new URL( link.href, window.location.href );
			} catch ( e ) {
				return;
			}
			$$( '[data-selector-row][data-required-choice="1"]' ).forEach( function ( row ) {
				var key = row.getAttribute( 'data-attribute-key' );
				var select = form.querySelector( 'select[name="attribute_' + key + '"]' );
				if ( select && select.value ) {
					url.searchParams.set( 'attribute_' + key, select.value );
				}
			} );
			link.href = url.toString();
		} );
	}

	/* Price before the selection is complete: the shared price of the matching variations,
	   otherwise "alates" + the lowest one. Never a range. */
	function initCandidatePrice() {
		var form = getForm();
		var price = $( '[data-single-product-price="1"]' );
		if ( ! form || ! price ) {
			return;
		}
		var variations = parseJson( form.getAttribute( 'data-product_variations' ), null );
		if ( ! Array.isArray( variations ) || ! variations.length ) {
			return;
		}
		var fromFormat = i18n.from || 'alates %s';

		function amountHtml( html ) {
			var box = document.createElement( 'div' );
			box.innerHTML = html;
			var node = box.querySelector( 'ins .woocommerce-Price-amount' ) || box.querySelector( '.woocommerce-Price-amount' );
			return node ? node.outerHTML : '';
		}

		document.addEventListener( 'sawerna:selection-change', function ( event ) {
			var state = event.detail || {};
			if ( state.variationId ) {
				return;
			}
			var chosen = {};
			$$( 'select[name^="attribute_"]', form ).forEach( function ( select ) {
				if ( select.value ) {
					chosen[ select.name ] = select.value;
				}
			} );
			var candidates = variations.filter( function ( variation ) {
				var attrs = variation.attributes || {};
				return variation.price_html && Object.keys( chosen ).every( function ( key ) {
					return ! attrs[ key ] || attrs[ key ] === chosen[ key ];
				} );
			} );
			if ( ! candidates.length ) {
				return;
			}
			var first = candidates[ 0 ];
			var same = candidates.every( function ( v ) {
				return v.display_price === first.display_price && v.display_regular_price === first.display_regular_price;
			} );
			if ( same ) {
				price.innerHTML = first.price_html;
				return;
			}
			var lowest = candidates.reduce( function ( a, b ) {
				return b.display_price < a.display_price ? b : a;
			} );
			var amount = amountHtml( lowest.price_html );
			if ( amount ) {
				price.innerHTML = '<span class="price sawerna-pp-price-from">' + fromFormat.split( '%s' ).join( amount ) + '</span>';
			}
		} );
	}

	function init() {
		initCandidatePrice();
		initJumps();
		initGallery();
		initGalleryNote();
		initAvailability();
		initFacts();
		initOptionPhotos();
		initColorLinks();
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
}() );
