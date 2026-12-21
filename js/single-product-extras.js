/**
 * Product page extras: contact panel, sale badge, measurements, mobile sticky bar.
 *
 * Consumes (does not implement) the selection contract from single-product.js:
 *  - bubbling CustomEvent 'sawerna:selection-change' on the cart form, detail:
 *    { complete, missingLabel, missingKey, missingText, variationId, priceHtml, selections: { pa_x: label } }
 *  - window.SawernaProductSelection = { focusMissing(), getState() }
 * Falls back to WooCommerce found_variation / reset_data when the contract is absent.
 */
( function () {
	'use strict';

	var settings = window.sawernaProductExtras || {};
	var i18n = settings.i18n || {};
	var state = null;
	var hasContract = false;
	var listeners = [];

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

	function getForm() {
		return $( '.sawerna-single-product__purchase form.cart' ) || $( 'form.variations_form' ) || $( 'form.cart' );
	}

	function getRealButton() {
		var form = getForm();
		return form ? $( '.single_add_to_cart_button', form ) : null;
	}

	/* ---------- State ---------- */

	function optionText( select ) {
		var option = select.options[ select.selectedIndex ];
		return option ? option.text.trim() : '';
	}

	// Fallback state read straight from the WooCommerce form.
	function readFormState( variation ) {
		var form = getForm();
		var selections = {};
		var complete = true;
		var variationId = 0;
		var priceHtml = '';

		if ( form && form.classList.contains( 'variations_form' ) ) {
			$$( 'select[name^="attribute_"]', form ).forEach( function ( select ) {
				if ( select.value ) {
					selections[ select.name ] = optionText( select );
				}
			} );
			var idInput = $( 'input.variation_id, input[name="variation_id"]', form );
			variationId = idInput ? parseInt( idInput.value, 10 ) || 0 : 0;
			complete = variationId > 0;
			if ( variation && variation.price_html ) {
				priceHtml = variation.price_html;
			}
		}

		return {
			complete: complete,
			missingLabel: '',
			missingKey: '',
			variationId: variationId,
			priceHtml: priceHtml,
			selections: selections,
		};
	}

	function setState( next ) {
		state = next || readFormState();
		listeners.forEach( function ( fn ) {
			fn( state );
		} );
	}

	function onChange( fn ) {
		listeners.push( fn );
		if ( state ) {
			fn( state );
		}
	}

	function initState() {
		document.addEventListener( 'sawerna:selection-change', function ( event ) {
			hasContract = true;
			setState( event.detail || null );
		} );

		var form = getForm();
		if ( window.jQuery && form ) {
			window.jQuery( form ).on( 'found_variation.sawernaExtras', function ( e, variation ) {
				if ( ! hasContract ) {
					setState( readFormState( variation ) );
				}
			} );
			window.jQuery( form ).on( 'reset_data.sawernaExtras', function () {
				if ( ! hasContract ) {
					setState( readFormState() );
				}
			} );
		}

		var api = window.SawernaProductSelection;
		if ( api && typeof api.getState === 'function' ) {
			hasContract = true;
			setState( api.getState() );
		} else {
			setState( readFormState() );
		}
	}

	/* ---------- Choices text ---------- */

	// single-product.js keys selections by taxonomy (pa_x); PHP labels use the form name (attribute_pa_x).
	function selectionFor( selections, key ) {
		if ( ! key ) {
			return '';
		}
		var bare = key.replace( /^attribute_/, '' );
		return selections[ key ] || selections[ bare ] || selections[ 'attribute_' + bare ] || '';
	}

	function rowLabel( key ) {
		var rows = $$( '[data-selector-row][data-attribute-key]' );
		for ( var i = 0; i < rows.length; i++ ) {
			if ( rows[ i ].getAttribute( 'data-attribute-key' ) === key ) {
				return ( rows[ i ].getAttribute( 'data-attribute-label' ) || '' ).replace( /:\s*$/, '' );
			}
		}
		return '';
	}

	function choiceLines( labels ) {
		var lines = [];
		var selections = ( state && state.selections ) || {};
		Object.keys( selections ).forEach( function ( key ) {
			var value = selections[ key ];
			if ( ! value ) {
				return;
			}
			var bare = key.replace( /^attribute_/, '' );
			var label = labels[ key ] || labels[ 'attribute_' + bare ] || rowLabel( key );
			lines.push( label ? label + ': ' + value : String( value ) );
		} );
		return lines;
	}

	/* ---------- Contact panel ---------- */

	function initContact() {
		var root = $( '[data-sawerna-contact]' );
		var dialog = root ? $( '[data-sawerna-contact-dialog]', root ) : null;
		if ( ! dialog ) {
			return;
		}

		var labels = parseJson( root.getAttribute( 'data-attribute-labels' ), {} );
		var lastTrigger = null;

		function refresh() {
			var lines = choiceLines( labels );
			var choices = $( '[data-sawerna-contact-choices]', dialog );
			if ( choices ) {
				choices.textContent = lines.join( ', ' );
			}

			var mail = $( '[data-sawerna-contact-mail]', dialog );
			var email = root.getAttribute( 'data-email' );
			if ( mail && email ) {
				var name = root.getAttribute( 'data-product-name' ) || '';
				var subject = ( i18n.mailSubject || '%s' ).replace( '%s', name );
				var body = [ i18n.mailGreeting || '', '', i18n.mailIntro || '', name ]
					.concat( lines )
					.concat( [ root.getAttribute( 'data-product-url' ) || '' ] )
					.join( '\r\n' );
				mail.setAttribute( 'href', 'mailto:' + email + '?subject=' + encodeURIComponent( subject ) + '&body=' + encodeURIComponent( body ) );
			}
		}

		function open( trigger ) {
			lastTrigger = trigger || null;
			refresh();
			document.documentElement.classList.add( 'sawerna-pp-contact-open' );
			if ( typeof dialog.showModal === 'function' ) {
				if ( ! dialog.open ) {
					dialog.showModal();
				}
			} else {
				dialog.setAttribute( 'open', '' );
			}
			$$( '[data-sawerna-contact-open]' ).forEach( function ( el ) {
				el.setAttribute( 'aria-expanded', 'true' );
			} );
		}

		function close() {
			if ( typeof dialog.close === 'function' && dialog.open ) {
				dialog.close();
			} else {
				dialog.removeAttribute( 'open' );
				onClosed();
			}
		}

		function onClosed() {
			document.documentElement.classList.remove( 'sawerna-pp-contact-open' );
			$$( '[data-sawerna-contact-open]' ).forEach( function ( el ) {
				el.setAttribute( 'aria-expanded', 'false' );
			} );
			if ( lastTrigger && lastTrigger.isConnected ) {
				lastTrigger.focus( { preventScroll: true } );
			}
			lastTrigger = null;
		}

		dialog.addEventListener( 'close', onClosed );

		// Click on the backdrop (the dialog box itself, outside the panel) closes it.
		dialog.addEventListener( 'click', function ( event ) {
			if ( event.target === dialog ) {
				close();
			}
		} );

		document.addEventListener( 'click', function ( event ) {
			var opener = event.target.closest( '[data-sawerna-contact-open]' );
			if ( opener ) {
				event.preventDefault();
				open( opener );
				return;
			}
			if ( event.target.closest( '[data-sawerna-contact-close]' ) ) {
				event.preventDefault();
				close();
			}
		} );

		onChange( function () {
			if ( dialog.open ) {
				refresh();
			}
		} );
	}

	/* ---------- Sale badge ---------- */

	function initSaleBadge() {
		var badge = $( '[data-sawerna-sale-badge]' );
		if ( ! badge || ! badge.hasAttribute( 'data-variations' ) ) {
			return;
		}

		var percents = parseJson( badge.getAttribute( 'data-variations' ), {} );
		var override = badge.getAttribute( 'data-override' ) || '';
		var form = getForm();
		var variations = form ? parseJson( form.getAttribute( 'data-product_variations' ), null ) : null;

		function show( percent ) {
			if ( percent > 0 ) {
				badge.textContent = override || '-' + percent + '%';
				badge.hidden = false;
			} else {
				badge.hidden = true;
			}
		}

		// Without a variation: show a percent only if all still-possible variations share it.
		function commonPercent() {
			if ( ! Array.isArray( variations ) || ! form ) {
				return 0;
			}
			var chosen = {};
			$$( 'select[name^="attribute_"]', form ).forEach( function ( select ) {
				if ( select.value ) {
					chosen[ select.name ] = select.value;
				}
			} );
			var found = null;
			for ( var i = 0; i < variations.length; i++ ) {
				var attrs = variations[ i ].attributes || {};
				var match = Object.keys( chosen ).every( function ( key ) {
					return ! attrs[ key ] || attrs[ key ] === chosen[ key ];
				} );
				if ( ! match ) {
					continue;
				}
				var percent = percents[ variations[ i ].variation_id ] || 0;
				if ( found === null ) {
					found = percent;
				} else if ( found !== percent ) {
					return 0;
				}
			}
			return found || 0;
		}

		onChange( function ( current ) {
			var id = current && current.variationId ? String( current.variationId ) : '';
			show( id ? percents[ id ] || 0 : commonPercent() );
		} );
	}

	/* ---------- Measurements ---------- */

	function initMeasurements() {
		var block = $( '[data-sawerna-measurements]' );
		if ( ! block ) {
			return;
		}

		var dims = parseJson( block.getAttribute( 'data-variation-dims' ), {} );
		var initial = {};
		$$( '[data-measure-key]', block ).forEach( function ( row ) {
			var dd = $( '[data-measure-value]', row );
			initial[ row.getAttribute( 'data-measure-key' ) ] = dd ? dd.textContent : '';
		} );

		function setRow( row, value ) {
			var dd = $( '[data-measure-value]', row );
			if ( dd ) {
				dd.textContent = value;
			}
			row.hidden = ! value;
		}

		onChange( function ( current ) {
			var selections = ( current && current.selections ) || {};
			var variationDims = current && current.variationId ? dims[ current.variationId ] : null;

			$$( '[data-measure-key]', block ).forEach( function ( row ) {
				var key = row.getAttribute( 'data-measure-key' );
				var attrKey = row.getAttribute( 'data-attribute-key' );

				if ( attrKey ) {
					var label = selectionFor( selections, attrKey );
					if ( label ) {
						var unit = row.getAttribute( 'data-unit' );
						label = String( label );
						setRow( row, unit && label.toLowerCase().indexOf( unit ) === -1 ? label + ' ' + unit : label );
					} else {
						setRow( row, row.getAttribute( 'data-all' ) || '' );
					}
					return;
				}

				if ( key.indexOf( 'dim_' ) === 0 ) {
					var dim = key.slice( 4 );
					setRow( row, variationDims && dim in variationDims ? variationDims[ dim ] : initial[ key ] );
				}
			} );
		} );
	}

	/* ---------- Mobile sticky bar ---------- */

	function initStickyBar() {
		var bar = $( '[data-sawerna-sticky-bar]' );
		var realButton = getRealButton();
		if ( ! bar || ! realButton || ! ( 'IntersectionObserver' in window ) ) {
			return;
		}

		var buy = $( '[data-sawerna-sticky-buy]', bar );
		var label = $( '[data-sawerna-sticky-label]', bar );
		var price = $( '[data-sawerna-sticky-price]', bar );
		var basePrice = price ? price.innerHTML : '';
		var mobile = window.matchMedia( '(max-width: 760px)' );
		var observer = null;
		var pastButton = false;

		function headerHeight() {
			var header = $( '.site-header' );
			if ( ! header ) {
				return 0;
			}
			var rect = header.getBoundingClientRect();
			return Math.max( 0, Math.round( rect.bottom ) );
		}

		function render() {
			var visible = mobile.matches && pastButton;
			if ( bar.hidden === visible ) {
				bar.hidden = ! visible;
			}
			document.documentElement.classList.toggle( 'sawerna-pp-sticky-visible', visible );
		}

		function observe() {
			if ( observer ) {
				observer.disconnect();
			}
			observer = new IntersectionObserver(
				function ( entries ) {
					entries.forEach( function ( entry ) {
						var top = entry.rootBounds ? entry.rootBounds.top : 0;
						// Visible bar only once the button's bottom edge went behind the header.
						pastButton = ! entry.isIntersecting && entry.boundingClientRect.bottom <= top + 1;
					} );
					render();
				},
				{ rootMargin: '-' + headerHeight() + 'px 0px 0px 0px', threshold: 0 }
			);
			observer.observe( realButton );
		}

		// IntersectionObserver misses a jump from below the button straight to above it (anchor
		// links, restored scroll, fast flings): no intersection change happens. Re-check on scroll.
		var scrollFrame = 0;
		window.addEventListener(
			'scroll',
			function () {
				if ( scrollFrame ) {
					return;
				}
				scrollFrame = window.requestAnimationFrame( function () {
					scrollFrame = 0;
					var next = realButton.getBoundingClientRect().bottom <= headerHeight() + 1;
					if ( next !== pastButton ) {
						pastButton = next;
						render();
					}
				} );
			},
			{ passive: true }
		);

		var resizeTimer = 0;
		window.addEventListener( 'resize', function () {
			window.clearTimeout( resizeTimer );
			resizeTimer = window.setTimeout( observe, 200 );
		} );
		if ( typeof mobile.addEventListener === 'function' ) {
			mobile.addEventListener( 'change', render );
		}
		observe();

		onChange( function ( current ) {
			var complete = ! current || current.complete;
			var hintOn = settings.missingHint === undefined || ( settings.missingHint !== '' && settings.missingHint !== false && settings.missingHint !== '0' ); // wp_localize_script sends false as ''.
			var hint = hintOn && current ? current.missingText || '' : '';
			var text = complete ? i18n.addToCart : hint || i18n.addToCart;
			if ( label && text ) {
				label.textContent = text;
			}
			if ( price ) {
				// priceHtml is WooCommerce-generated price markup from the variation payload.
				price.innerHTML = current && current.priceHtml ? current.priceHtml : basePrice;
			}
			buy.classList.toggle( 'is-incomplete', ! complete );
		} );

		buy.addEventListener( 'click', function ( event ) {
			event.preventDefault();
			var api = window.SawernaProductSelection;

			if ( state && ! state.complete ) {
				if ( api && typeof api.focusMissing === 'function' ) {
					api.focusMissing();
				} else {
					realButton.scrollIntoView( { block: 'center', behavior: 'smooth' } );
				}
				return;
			}

			// One tap = one click on the real button, so WooCommerce submits once.
			realButton.click();
		} );
	}

	function init() {
		initState();
		initContact();
		initSaleBadge();
		initMeasurements();
		initStickyBar();
		// Re-emit current state to late listeners.
		setState( state );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
}() );
