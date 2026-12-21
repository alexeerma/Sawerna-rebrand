/**
 * Mini cart drawer: open/close, focus trap, quantity and remove via AJAX fragments.
 *
 * Works for both drawer versions through the shared data-mini-cart-* hooks:
 * - original drawer (theme inc/woocommerce.php, .sawerna-mini-cart__*),
 * - redesigned drawer (sawerna-core mini-cart-b.php, .sawerna-mini-cart-b__*, data-mini-cart-panel).
 */
(function() {
  'use strict';

  const doc = document;
  const body = doc.body;
  const drawer = doc.querySelector('[data-mini-cart="1"]');
  const config = window.sawernaMiniCart || {};
  const pendingKeys = new Set();

  if (!drawer) {
    return;
  }

  const panel = drawer.querySelector('[data-mini-cart-panel]') || drawer.querySelector('.sawerna-mini-cart__panel');
  const purchaseRoot = doc.querySelector('.sawerna-single-product__purchase');
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const ROW_CONTROLS = ['data-mini-cart-increase', 'data-mini-cart-decrease', 'data-mini-cart-remove'];
  let lastActiveElement = null;
  let lastOutsideFocus = null;

  // Last focused element outside the drawer: the add-to-cart button is disabled (and loses focus) while it submits.
  doc.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLElement && !drawer.contains(event.target)) {
      lastOutsideFocus = event.target;
    }
  });

  const getStatusNode = () => {
    if (!purchaseRoot) {
      return null;
    }

    let node = purchaseRoot.querySelector('.sawerna-single-product__cart-feedback');
    if (node) {
      return node;
    }

    node = doc.createElement('p');
    node.className = 'sawerna-single-product__cart-feedback';
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    node.hidden = true;
    purchaseRoot.appendChild(node);
    return node;
  };

  const clearLegacyViewCartLinks = () => {
    if (!purchaseRoot) {
      return;
    }

    purchaseRoot.querySelectorAll('.added_to_cart.wc-forward').forEach((link) => {
      link.remove();
    });
  };

  const syncTriggerState = (isOpen) => {
    doc.querySelectorAll('[data-mini-cart-trigger]').forEach((trigger) => {
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  };

  const isOpen = () => drawer.classList.contains('is-open');

  const focusableInPanel = () => {
    if (!panel) {
      return [];
    }

    return Array.from(panel.querySelectorAll(FOCUSABLE)).filter((node) => {
      return node.getClientRects().length > 0 && !node.closest('[hidden], [aria-hidden="true"]');
    });
  };

  const openCart = () => {
    if (!drawer.hidden && isOpen()) {
      return;
    }

    const active = doc.activeElement;
    lastActiveElement = active instanceof HTMLElement && active !== body && !drawer.contains(active) ? active : lastOutsideFocus;
    drawer.hidden = false;
    body.classList.add('sawerna-mini-cart-open');
    window.requestAnimationFrame(() => {
      drawer.classList.add('is-open');
      syncTriggerState(true);
      if (panel) {
        panel.focus({ preventScroll: true });
      }
    });
  };

  // Cart fragments re-render the header triggers, so the element that opened the drawer may be gone by now.
  const focusReturnTarget = (node) => {
    if (!(node instanceof HTMLElement)) {
      return null;
    }

    if (node.isConnected) {
      return node;
    }

    if (!node.hasAttribute('data-mini-cart-trigger')) {
      return null;
    }

    const variant = Array.from(node.classList).find((name) => /--(desktop|mobile)$/.test(name));
    const sameTrigger = variant ? doc.querySelector('[data-mini-cart-trigger].' + variant) : null;

    return sameTrigger || Array.from(doc.querySelectorAll('[data-mini-cart-trigger]')).find((el) => el.getClientRects().length > 0) || null;
  };

  const closeCart = () => {
    drawer.classList.remove('is-open');
    syncTriggerState(false);
    window.setTimeout(() => {
      if (isOpen()) {
        return;
      }

      drawer.hidden = true;
      drawer.classList.remove('is-added');
      body.classList.remove('sawerna-mini-cart-open');

      const returnTarget = focusReturnTarget(lastActiveElement);
      if (returnTarget) {
        returnTarget.focus({ preventScroll: true });
      }
      lastActiveElement = null;
    }, 280);
  };

  const replaceFragments = (fragments) => {
    if (!fragments) {
      return;
    }

    Object.keys(fragments).forEach((selector) => {
      const html = fragments[selector];

      if (window.jQuery) {
        window.jQuery(selector).replaceWith(html);
        return;
      }

      doc.querySelectorAll(selector).forEach((node) => {
        node.outerHTML = html;
      });
    });
  };

  // Remember which row control had focus so it can be restored after the row is re-rendered.
  const focusDescriptor = (node) => {
    if (!(node instanceof HTMLElement) || !drawer.contains(node)) {
      return '';
    }

    const attribute = ROW_CONTROLS.find((name) => node.hasAttribute(name));
    if (!attribute) {
      return '';
    }

    const value = node.getAttribute(attribute) || '';
    return '[' + attribute + '="' + (window.CSS && window.CSS.escape ? window.CSS.escape(value) : value) + '"]';
  };

  const restoreFocus = (descriptor) => {
    if (!isOpen() || !panel) {
      return;
    }

    const target = descriptor ? panel.querySelector(descriptor) : null;
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
      return;
    }

    panel.focus({ preventScroll: true });
  };

  const setRowBusy = (cartItemKey, isBusy) => {
    if (!cartItemKey) {
      return;
    }

    const row = Array.from(doc.querySelectorAll('[data-mini-cart-item]')).find((item) => {
      return item.getAttribute('data-mini-cart-item') === cartItemKey;
    });
    if (!row) {
      return;
    }

    row.classList.toggle('is-updating', isBusy);
    row.setAttribute('aria-busy', isBusy ? 'true' : 'false');
    row.querySelectorAll('button').forEach((button) => {
      button.disabled = isBusy;
    });
  };

  const requestCartAction = async (action, payload, cartItemKey) => {
    if (!config.ajaxUrl || !config.nonce || !window.fetch || !action || pendingKeys.has(cartItemKey)) {
      return;
    }

    const descriptor = focusDescriptor(doc.activeElement);
    pendingKeys.add(cartItemKey);
    setRowBusy(cartItemKey, true);

    const bodyPayload = new URLSearchParams({
      action,
      nonce: config.nonce,
      ...payload,
    });

    try {
      const response = await fetch(config.ajaxUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: bodyPayload.toString(),
      });
      const data = await response.json();

      if (!data || !data.success || !data.data || !data.data.fragments) {
        throw new Error('Invalid mini-cart response');
      }

      drawer.classList.remove('is-added');
      replaceFragments(data.data.fragments);
    } catch (error) {
      window.console.error('[Sawerna mini-cart] Request failed', error);
    } finally {
      pendingKeys.delete(cartItemKey);
      setRowBusy(cartItemKey, false);
      restoreFocus(descriptor);
    }
  };

  doc.addEventListener('click', (event) => {
    const removeButton = event.target.closest('[data-mini-cart-remove]');
    if (removeButton) {
      event.preventDefault();
      requestCartAction(
        'sawerna_mini_cart_remove_item',
        { cart_item_key: removeButton.getAttribute('data-mini-cart-remove') || '' },
        removeButton.getAttribute('data-mini-cart-remove') || ''
      );
      return;
    }

    const quantityButton = event.target.closest('[data-mini-cart-increase], [data-mini-cart-decrease]');
    if (quantityButton) {
      event.preventDefault();

      const row = quantityButton.closest('[data-mini-cart-item]');
      const cartItemKey = row ? row.getAttribute('data-mini-cart-item') || '' : '';
      const currentQuantity = row ? parseInt(row.getAttribute('data-mini-cart-quantity') || '1', 10) || 1 : 1;
      const isIncrease = quantityButton.hasAttribute('data-mini-cart-increase');

      // Redesigned drawer (prototype): "−" on quantity 1 removes the line.
      if (!isIncrease && currentQuantity <= 1 && quantityButton.hasAttribute('data-mini-cart-remove-at-one') && cartItemKey) {
        requestCartAction('sawerna_mini_cart_remove_item', { cart_item_key: cartItemKey }, cartItemKey);
        return;
      }

      const nextQuantity = isIncrease ? currentQuantity + 1 : Math.max(1, currentQuantity - 1);

      if (!cartItemKey || nextQuantity === currentQuantity) {
        return;
      }

      requestCartAction(
        'sawerna_mini_cart_update_quantity',
        {
          cart_item_key: cartItemKey,
          quantity: String(nextQuantity),
        },
        cartItemKey
      );
      return;
    }

    const trigger = event.target.closest('[data-mini-cart-trigger]');
    if (trigger) {
      event.preventDefault();
      drawer.classList.remove('is-added');
      openCart();
      return;
    }

    if (event.target.closest('[data-mini-cart-close]')) {
      event.preventDefault();
      closeCart();
    }
  });

  doc.addEventListener('keydown', (event) => {
    if (!isOpen()) {
      return;
    }

    if (event.key === 'Escape') {
      closeCart();
      return;
    }

    // Keep keyboard focus inside the open dialog.
    if (event.key !== 'Tab' || !panel) {
      return;
    }

    const nodes = focusableInPanel();
    if (!nodes.length) {
      event.preventDefault();
      panel.focus({ preventScroll: true });
      return;
    }

    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = doc.activeElement;

    if (!panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const openAfterAdd = () => {
    drawer.classList.add('is-added');
    openCart();
  };

  if (window.jQuery) {
    window.jQuery(doc.body).on('added_to_cart', function(event, fragments) {
      replaceFragments(fragments);
      openAfterAdd();
    });
  }

  doc.body.addEventListener('sawerna:added_to_cart', (event) => {
    const detail = event.detail || {};
    replaceFragments(detail.fragments);
    clearLegacyViewCartLinks();
    openAfterAdd();
  });

  doc.body.addEventListener('sawerna:single_product_added', (event) => {
    const detail = event.detail || {};
    const statusNode = getStatusNode();

    clearLegacyViewCartLinks();

    if (!statusNode) {
      return;
    }

    const miniCartI18n = (window.sawernaMiniCart && window.sawernaMiniCart.i18n) || {};
    statusNode.textContent = detail.message || miniCartI18n.addedToCart || 'Toode lisati ostukorvi.';
    statusNode.classList.toggle('is-error', detail.type === 'error');
    statusNode.hidden = false;
  });

  clearLegacyViewCartLinks();
})();
