/**
 * Desktop mega menu panels ("Kategooriad piltidega", sawerna-core/includes/mega-menu.php).
 *
 * Disclosure pattern: each rich top-level item is a <button aria-expanded aria-controls>
 * followed by its panel. Mouse: hover intent (open after a short delay, close after
 * leaving). Touch and keyboard: click / Enter / Space toggles. ArrowDown opens and
 * moves into the panel, ArrowLeft/Right move along the bar, Escape and the close
 * button close and return focus to the trigger. Leaving the item with Tab closes it.
 * Classic items keep their CSS hover dropdowns untouched.
 */
( function () {
	'use strict';

	var menu = document.querySelector( '.sawerna-header__mega-menu-nav .sawerna-mega-menu' );
	if ( ! menu ) {
		return;
	}

	// Classic (CSS hover) dropdowns with a footer bar: the close button / Escape dismiss the
	// dropdown until the pointer comes back or focus moves out of the item.
	menu.querySelectorAll( ':scope > li > .sub-menu > .sawerna-mega-menu__footer-slot' ).forEach( function ( slot ) {
		var li = slot.parentElement.parentElement;
		var link = li.querySelector( ':scope > a' );
		function dismiss() {
			li.classList.add( 'is-dismissed' );
			if ( link ) {
				link.focus( { preventScroll: true } );
			}
		}
		function reset() {
			li.classList.remove( 'is-dismissed' );
		}
		var closeButton = slot.querySelector( '.sawerna-mega-panel__close' );
		if ( closeButton ) {
			closeButton.addEventListener( 'click', dismiss );
		}
		li.addEventListener( 'keydown', function ( event ) {
			if ( event.key === 'Escape' && li.contains( document.activeElement ) && ! li.classList.contains( 'is-dismissed' ) ) {
				event.preventDefault();
				dismiss();
			}
		} );
		// Stays dismissed while focus sits on the trigger link (focus-within would reopen it);
		// re-entering with the pointer or ArrowDown on the link opens it again.
		li.addEventListener( 'pointerenter', reset );
		if ( link ) {
			link.addEventListener( 'keydown', function ( event ) {
				if ( event.key === 'ArrowDown' && li.classList.contains( 'is-dismissed' ) ) {
					event.preventDefault();
					reset();
				}
			} );
		}
		li.addEventListener( 'focusout', function ( event ) {
			if ( ! event.relatedTarget || ! li.contains( event.relatedTarget ) ) {
				reset();
			}
		} );
	} );

	if ( ! menu.querySelector( '.sawerna-mega-menu__trigger' ) ) {
		return;
	}

	var desktop = window.matchMedia( '(min-width: 1025px)' );
	var OPEN_DELAY = 150;
	var SWITCH_DELAY = 90;
	var CLOSE_DELAY = 220;
	var active = null;
	var mode = '';
	var timer = null;

	menu.classList.add( 'is-enhanced' );

	function topItems() {
		return Array.prototype.filter.call( menu.children, function ( li ) {
			return li.tagName === 'LI';
		} );
	}

	function focusables( li ) {
		var el = li.querySelector( ':scope > a, :scope > button' );
		return el;
	}

	function fitPanel( panel ) {
		var top = panel.getBoundingClientRect().top;
		panel.style.maxHeight = Math.max( 240, window.innerHeight - Math.max( 0, top ) ) + 'px';
	}

	function eagerImages( panel ) {
		panel.querySelectorAll( 'img[loading="lazy"]' ).forEach( function ( img ) {
			img.loading = 'eager';
		} );
	}

	function close( restoreFocus ) {
		clearTimeout( timer );
		if ( ! active ) {
			return;
		}
		var entry = active;
		active = null;
		mode = '';
		entry.panel.hidden = true;
		entry.button.setAttribute( 'aria-expanded', 'false' );
		entry.li.classList.remove( 'is-open' );
		menu.classList.remove( 'has-open-panel' );
		if ( restoreFocus ) {
			entry.button.focus( { preventScroll: true } );
		}
	}

	function open( entry, reason ) {
		clearTimeout( timer );
		if ( ! desktop.matches ) {
			return;
		}
		if ( active !== entry ) {
			close( false );
			active = entry;
			eagerImages( entry.panel );
			entry.panel.hidden = false;
			entry.panel.scrollTop = 0;
			entry.button.setAttribute( 'aria-expanded', 'true' );
			entry.li.classList.add( 'is-open' );
			menu.classList.add( 'has-open-panel' );
			fitPanel( entry.panel );
		}
		mode = reason;
	}

	var items = topItems();

	items.forEach( function ( li, index ) {
		var control = focusables( li );
		if ( ! control ) {
			return;
		}

		// Arrow keys move along the bar (links and panel triggers alike).
		control.addEventListener( 'keydown', function ( event ) {
			if ( event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' ) {
				return;
			}
			event.preventDefault();
			var step = event.key === 'ArrowLeft' ? -1 : 1;
			var next = items[ ( index + step + items.length ) % items.length ];
			var nextControl = focusables( next );
			var wasOpen = Boolean( active );
			close( false );
			if ( nextControl ) {
				nextControl.focus();
				if ( wasOpen && next.__sawernaMega ) {
					open( next.__sawernaMega, 'keyboard' );
				}
			}
		} );

		var button = li.querySelector( ':scope > .sawerna-mega-menu__trigger' );
		var panel = button ? document.getElementById( button.getAttribute( 'aria-controls' ) ) : null;

		if ( ! button || ! panel ) {
			// Plain items and classic dropdowns: hovering them closes an open panel.
			li.addEventListener( 'pointerenter', function ( event ) {
				if ( event.pointerType !== 'mouse' || ! active ) {
					return;
				}
				clearTimeout( timer );
				timer = setTimeout( function () {
					close( false );
				}, SWITCH_DELAY );
			} );
			return;
		}

		var entry = { li: li, button: button, panel: panel };
		li.__sawernaMega = entry;

		button.addEventListener( 'pointerenter', function ( event ) {
			if ( event.pointerType !== 'mouse' || ! desktop.matches ) {
				return;
			}
			clearTimeout( timer );
			if ( active !== entry ) {
				eagerImages( panel );
				timer = setTimeout( function () {
					open( entry, 'hover' );
				}, active ? SWITCH_DELAY : OPEN_DELAY );
			}
		} );

		panel.addEventListener( 'pointerenter', function () {
			clearTimeout( timer );
		} );

		li.addEventListener( 'pointerleave', function ( event ) {
			if ( event.pointerType !== 'mouse' ) {
				return;
			}
			clearTimeout( timer );
			if ( active === entry && mode === 'hover' ) {
				timer = setTimeout( function () {
					close( false );
				}, CLOSE_DELAY );
			}
		} );

		button.addEventListener( 'click', function () {
			if ( active === entry && mode !== 'hover' ) {
				close( false );
			} else {
				open( entry, 'toggle' );
			}
		} );

		button.addEventListener( 'keydown', function ( event ) {
			if ( event.key === 'ArrowDown' ) {
				event.preventDefault();
				open( entry, 'keyboard' );
				var first = panel.querySelector( 'a, button' );
				if ( first ) {
					first.focus();
				}
			}
		} );

		li.addEventListener( 'focusout', function ( event ) {
			if ( active === entry && event.relatedTarget && ! li.contains( event.relatedTarget ) ) {
				close( false );
			}
		} );

		var closeButton = panel.querySelector( '.sawerna-mega-panel__close' );
		if ( closeButton ) {
			closeButton.addEventListener( 'click', function () {
				close( true );
			} );
		}

		panel.addEventListener( 'click', function ( event ) {
			if ( event.target.closest( 'a' ) ) {
				close( false );
			}
		} );
	} );

	document.addEventListener( 'pointerdown', function ( event ) {
		if ( active && ! active.li.contains( event.target ) ) {
			close( false );
		}
	} );

	document.addEventListener( 'keydown', function ( event ) {
		if ( event.key === 'Escape' && active ) {
			event.preventDefault();
			event.stopPropagation();
			close( true );
		}
	}, true );

	var fitFrame = null;
	function refit() {
		if ( ! active || fitFrame ) {
			return;
		}
		fitFrame = window.requestAnimationFrame( function () {
			fitFrame = null;
			if ( active ) {
				fitPanel( active.panel );
			}
		} );
	}
	window.addEventListener( 'resize', refit );
	window.addEventListener( 'scroll', refit, { passive: true } );

	var onChange = function () {
		close( false );
	};
	if ( typeof desktop.addEventListener === 'function' ) {
		desktop.addEventListener( 'change', onChange );
	} else if ( typeof desktop.addListener === 'function' ) {
		desktop.addListener( onChange );
	}
}() );
