(() => {
  const variationForm = document.querySelector('.sawerna-single-product__purchase .variations_form');
  const mainGallerySizes = '(max-width: 767px) calc(100vw - 20px), 700px';
  const topPrice = document.querySelector('[data-single-product-price="1"]');
  const topSku = document.querySelector('[data-single-product-sku="1"]');
  const topSkuText = document.querySelector('[data-single-product-sku-text="1"]');
  const topBadges = document.querySelector('[data-single-product-badges="1"]');
  const topLocationBadges = document.querySelector('[data-single-product-location-badges="1"]');
  const topLocationBadgeTemplate = topLocationBadges
    ? topLocationBadges.querySelector('[data-single-product-location-badge-template="1"]')
    : null;
  const topStockBadge = document.querySelector('[data-single-product-stock-badge="1"]');
  const topStockBadgeText = document.querySelector('[data-single-product-stock-badge-text="1"]');
  const pdfWrap = document.querySelector('[data-single-product-pdf="1"]');
  const pdfLink = document.querySelector('[data-single-product-pdf-link="1"]');
  const defaultPdfUrl = pdfLink ? pdfLink.getAttribute('href') || '' : '';
  const paymentSummaryTitle = document.querySelector('[data-payment-summary-title="1"]');
  const paymentSummaryDetail = document.querySelector('[data-payment-summary-detail="1"]');

  const paymentDrawer = document.querySelector('[data-payment-drawer="1"]');
  const paymentDrawerOpenButtons = Array.from(document.querySelectorAll('[data-payment-drawer-open="1"]'));
  const paymentDrawerCloseButtons = paymentDrawer ? Array.from(paymentDrawer.querySelectorAll('[data-payment-drawer-close="1"]')) : [];
  let paymentDrawerCloseTimer = null;
  let paymentDrawerLastTrigger = null;
  const i18nConfig = (window.sawernaSingleProduct && window.sawernaSingleProduct.i18n) || {};
  const t = (key, fallback) => (typeof i18nConfig[key] === 'string' && i18nConfig[key] !== '' ? i18nConfig[key] : fallback);
  const fillPlaceholders = (format, values) => {
    let index = 0;
    return String(format).replace(/%(\d+\$)?s/g, (match, position) => {
      const valueIndex = position ? parseInt(position, 10) - 1 : index++;
      return values[valueIndex] !== undefined ? String(values[valueIndex]) : '';
    });
  };

  const extractCurrentPrice = () => {
    if (!topPrice) {
      return 0;
    }

    const preferredNode = topPrice.querySelector('ins .woocommerce-Price-amount bdi')
      || topPrice.querySelector('.woocommerce-Price-amount bdi');
    const rawText = preferredNode ? preferredNode.textContent || '' : topPrice.textContent || '';
    const normalized = rawText
      .replace(/\s/g, '')
      .replace(/[^\d,.-]/g, '')
      .replace(/\.(?=.*\.)/g, '')
      .replace(',', '.');
    const amount = parseFloat(normalized);

    return Number.isFinite(amount) ? amount : 0;
  };

  const formatEuroAmount = (amount) => new Intl.NumberFormat('et-EE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

  const jarelmaksProviders = (() => {
    try {
      const raw = paymentDrawer ? paymentDrawer.getAttribute('data-jarelmaks-providers') : null;
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (e) { /* fall through */ }
    return [{ label: t('providerInbank', 'Inbank – 0% intress'), apr: 0 }, { label: t('providerEsto', 'ESTO – ~24% aastaintress'), apr: 24 }];
  })();

  const providerSelectEl = paymentDrawer ? paymentDrawer.querySelector('[data-payment-calc-provider="1"]') : null;
  if (providerSelectEl && jarelmaksProviders.length > 0) {
    providerSelectEl.innerHTML = '';
    jarelmaksProviders.forEach((p, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = String(p.label || '');
      providerSelectEl.appendChild(opt);
    });
  }

  const calcAnnuity = (principal, monthlyRate, months) => {
    if (monthlyRate === 0 || months === 0) return months > 0 ? principal / months : 0;
    const r = monthlyRate;
    const n = months;
    return principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
  };

  const getCalcInputs = () => {
    const providerEl = paymentDrawer ? paymentDrawer.querySelector('[data-payment-calc-provider="1"]') : null;
    const periodEl = paymentDrawer ? paymentDrawer.querySelector('[data-payment-calc-period="1"]') : null;
    const downEl = paymentDrawer ? paymentDrawer.querySelector('[data-payment-calc-downpayment="1"]') : null;
    const providerIndex = providerEl ? parseInt(providerEl.value, 10) : 0;
    const providerConfig = jarelmaksProviders[providerIndex] || jarelmaksProviders[0] || { label: '', apr: '0' };
    return {
      providerConfig,
      months: periodEl ? Math.max(1, parseInt(periodEl.value, 10) || 12) : 12,
      downpayment: downEl ? Math.max(0, parseFloat(downEl.value) || 0) : 0,
    };
  };

  const syncPaymentPlans = () => {
    const price = extractCurrentPrice();
    const { providerConfig, months, downpayment } = getCalcInputs();
    const amountEl = paymentDrawer ? paymentDrawer.querySelector('[data-payment-calc-amount="1"]') : null;

    const principal = Math.max(0, price - downpayment);
    const aprPercent = parseFloat(String(providerConfig.apr)) || 0;
    const monthlyRate = aprPercent / 100 / 12;
    const monthly = principal > 0 && months > 0 ? calcAnnuity(principal, monthlyRate, months) : 0;

    if (amountEl) {
      amountEl.textContent = price > 0 && monthly > 0
        ? `${months} × ${formatEuroAmount(monthly)}`
        : '...';
    }

    if (paymentSummaryTitle && paymentSummaryDetail && price > 0 && monthly > 0) {
      paymentSummaryTitle.textContent = fillPlaceholders(t('paymentSummaryTitle', 'Või al. %1$s × %2$s'), [months, formatEuroAmount(monthly)]);
      paymentSummaryDetail.textContent = fillPlaceholders(t('paymentSummaryDetail', 'kasutades %s'), [providerConfig.label]);
    }
  };

  const openPaymentDrawer = (trigger) => {
    if (!paymentDrawer) {
      return;
    }

    if (paymentDrawerCloseTimer) {
      window.clearTimeout(paymentDrawerCloseTimer);
      paymentDrawerCloseTimer = null;
    }

    paymentDrawerLastTrigger = trigger || null;
    paymentDrawer.hidden = false;
    paymentDrawer.classList.add('is-mounted');
    document.body.classList.add('sawerna-selector-drawer-open');
    paymentDrawerOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'true'));
    window.requestAnimationFrame(() => {
      paymentDrawer.classList.add('is-open');
    });
  };

  const closePaymentDrawer = () => {
    if (!paymentDrawer) {
      return;
    }

    paymentDrawer.classList.remove('is-open');
    document.body.classList.remove('sawerna-selector-drawer-open');
    paymentDrawerOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'false'));

    paymentDrawerCloseTimer = window.setTimeout(() => {
      paymentDrawer.hidden = true;
      paymentDrawer.classList.remove('is-mounted');

      if (paymentDrawerLastTrigger) {
        paymentDrawerLastTrigger.focus();
      }

      paymentDrawerLastTrigger = null;
      paymentDrawerCloseTimer = null;
    }, 320);
  };

  if (topPrice) {
    topPrice.dataset.initialHtml = topPrice.innerHTML;
  }

  if (topSkuText) {
    topSkuText.dataset.initialText = (topSkuText.textContent || '').trim();
  }

  const locationBadgeIntro = t('locationBadge', 'Tule tutvu näidisega %s').split('%s')[0];

  const combineLocationBadgeTexts = (texts) => {
    const normalizedTexts = texts
      .map((item) => String(item || '').trim())
      .filter(Boolean);

    if (normalizedTexts.length <= 1) {
      return normalizedTexts;
    }

    const locationTexts = normalizedTexts
      .filter((text) => text.startsWith(locationBadgeIntro))
      .map((text) => text.slice(locationBadgeIntro.length).trim())
      .filter(Boolean);

    if (locationTexts.length === normalizedTexts.length) {
      return [`${locationBadgeIntro}${locationTexts.join(', ')}`];
    }

    return [normalizedTexts.join(', ')];
  };

  const normalizeLocationBadgeTexts = (value) => {
    if (Array.isArray(value)) {
      return combineLocationBadgeTexts(value);
    }

    if (typeof value !== 'string') {
      return [];
    }

    const text = value.trim();
    if (!text) {
      return [];
    }

    return [text];
  };

  const getCurrentLocationBadgeTexts = () => {
    if (!topLocationBadges) {
      return [];
    }

    return Array.from(topLocationBadges.querySelectorAll('[data-single-product-location-badge-text="1"]'))
      .map((node) => (node.textContent || '').trim())
      .filter(Boolean);
  };

  const initialLocationBadgeTexts = getCurrentLocationBadgeTexts();

  const renderLocationBadges = (texts) => {
    if (!topLocationBadges) {
      return;
    }

    const normalizedTexts = normalizeLocationBadgeTexts(texts);
    const existingBadges = Array.from(topLocationBadges.querySelectorAll('[data-single-product-location-badge="1"]'));

    existingBadges.forEach((badge) => badge.remove());

    normalizedTexts.forEach((text) => {
      if (!topLocationBadgeTemplate || !topLocationBadgeTemplate.content.firstElementChild) {
        return;
      }

      const badge = topLocationBadgeTemplate.content.firstElementChild.cloneNode(true);
      const textNode = badge.querySelector('[data-single-product-location-badge-text="1"]');

      if (textNode) {
        textNode.textContent = text;
      }

      topLocationBadges.insertBefore(badge, topLocationBadgeTemplate);
    });

    topLocationBadges.hidden = !normalizedTexts.length;
  };

  if (topStockBadgeText) {
    topStockBadgeText.dataset.initialText = (topStockBadgeText.textContent || '').trim();
  }

  const syncTopBadgesVisibility = () => {
    if (!topBadges) {
      return;
    }

    const hasLocationText = Boolean(getCurrentLocationBadgeTexts().length);
    const hasStockText = Boolean(topStockBadgeText && (topStockBadgeText.textContent || '').trim());

    if (topLocationBadges) {
      topLocationBadges.hidden = !hasLocationText;
    }

    if (topStockBadge) {
      topStockBadge.hidden = !hasStockText;
    }

    topBadges.hidden = !hasLocationText && !hasStockText;
  };

  const updateTopVariationSummary = (variation) => {
    if (topPrice) {
      if (variation && variation.price_html) {
        topPrice.innerHTML = variation.price_html;
      } else if (topPrice.dataset.initialHtml) {
        topPrice.innerHTML = topPrice.dataset.initialHtml;
      }
    }

    if (topSku && topSkuText) {
      let nextText = (topSkuText.dataset.initialText || '').trim();

      if (variation && typeof variation.sku === 'string' && variation.sku.trim()) {
        nextText = variation.sku.trim();
      }

      topSkuText.textContent = nextText;
      topSku.hidden = !nextText;
    }

    if (topLocationBadges) {
      let nextTexts = initialLocationBadgeTexts.slice();

      if (variation && Array.isArray(variation.sawerna_location_badge_texts)) {
        nextTexts = variation.sawerna_location_badge_texts;
      } else if (variation && typeof variation.sawerna_location_badge_text === 'string') {
        nextTexts = normalizeLocationBadgeTexts(variation.sawerna_location_badge_text);
      }

      renderLocationBadges(nextTexts);
    }

    if (topStockBadge && topStockBadgeText) {
      let nextText = (topStockBadgeText.dataset.initialText || '').trim();

      if (variation) {
        const sawernaStockText = typeof variation.sawerna_stock_badge_text === 'string'
          ? variation.sawerna_stock_badge_text.trim()
          : '';

        if (sawernaStockText) {
          nextText = sawernaStockText;
        } else if (variation.is_in_stock === false) {
          nextText = t('outOfStock', 'Laost otsas');
        } else {
          nextText = '';
        }
      }

      topStockBadgeText.textContent = nextText;
    }

    syncTopBadgesVisibility();
    syncPaymentPlans();
  };

  const isSafePdfUrl = (value) => typeof value === 'string' && /^(https?:)?\/\//i.test(value);

  const updatePdfButton = (variation) => {
    if (!pdfWrap || !pdfLink) return;

    const variationUrl = variation && isSafePdfUrl(variation.sawerna_pdf_url) ? variation.sawerna_pdf_url : '';
    const url = variationUrl || defaultPdfUrl;

    if (url) {
      pdfLink.setAttribute('href', url);
      pdfWrap.hidden = false;
    } else {
      pdfLink.setAttribute('href', '');
      pdfWrap.hidden = true;
    }
  };

  if (window.jQuery && variationForm) {
    window.jQuery(variationForm).on('found_variation', (event, variation) => {
      updateTopVariationSummary(variation);
      updatePdfButton(variation);
    });

    window.jQuery(variationForm).on('reset_data', () => {
      updateTopVariationSummary(null);
      updatePdfButton(null);
    });
  }

  if (paymentDrawer) {
    paymentDrawerOpenButtons.forEach((button) => {
      button.addEventListener('click', () => {
        syncPaymentPlans();
        openPaymentDrawer(button);
      });
    });

    paymentDrawerCloseButtons.forEach((button) => {
      button.addEventListener('click', closePaymentDrawer);
    });

    const calcForm = paymentDrawer.querySelector('[data-payment-calc="1"]');
    if (calcForm) {
      calcForm.addEventListener('change', syncPaymentPlans);
      calcForm.addEventListener('input', syncPaymentPlans);
    }
  }

  /*
   * Inline option rows (replaces the old selector drawer).
   *
   * Every attribute is a row: title, chosen value and an arrow. The row opens in place and the
   * option buttons drive WooCommerce's native <select>s (plus THWEPO radios), so WooCommerce still
   * finds the variation, price, image and stock. Preselection happens server-side through the
   * product's default attributes; nothing here clears it.
   *
   * Contract for other scripts (sticky bar, contact panel):
   * - CustomEvent 'sawerna:selection-change' on the cart form, detail = getState().
   * - window.SawernaProductSelection = { focusMissing(), getState() }.
   */
  const selectorsRoot = document.querySelector('[data-product-attribute-selectors="1"]');
  const purchaseForm = variationForm || document.querySelector('.sawerna-single-product__purchase form.cart');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const lowerFirst = (value) => {
    const text = String(value || '').trim().replace(/:$/, '');
    if (text.length > 1 && text[1] === text[1].toUpperCase() && text[1] !== text[1].toLowerCase()) {
      return text; // Keep acronyms such as "LED".
    }
    return text.charAt(0).toLowerCase() + text.slice(1);
  };

  let selectionApi = null;

  if (selectorsRoot) {
    const form = variationForm;
    const featuresEl = selectorsRoot.querySelector('.sawerna-single-product__features');
    const statusEl = selectorsRoot.querySelector('[data-selector-status="1"]');
    // Fabric card rendered by PHP but not yet placed (no native fabric row): goes after the THWEPO "kangas" row.
    const pendingFabricCard = selectorsRoot.querySelector('[data-fabric-card-pending="1"]');
    const thwepoTable = document.querySelector('.sawerna-single-product__purchase table.extra-options');
    let rowCounter = 0;

    // Build an empty row with the same markup as the PHP template (used for THWEPO fields).
    const createRowShell = ({ key, title, label, missingText, required, swatchType }) => {
      rowCounter += 1;
      const id = `sawerna-option-thwepo-${rowCounter}`;
      const arrowImg = selectorsRoot.querySelector('.sawerna-single-product__feature-arrow img');
      const row = document.createElement('div');
      row.className = 'sawerna-single-product__option-row is-empty';
      row.setAttribute('data-selector-row', '1');
      row.setAttribute('data-attribute-key', key);
      row.setAttribute('data-attribute-name', key);
      row.setAttribute('data-attribute-label', label);
      row.setAttribute('data-missing-text', missingText);
      row.setAttribute('data-required-choice', required ? '1' : '0');

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'sawerna-single-product__feature-row sawerna-single-product__feature-row--selector';
      toggle.id = `${id}-toggle`;
      toggle.setAttribute('data-selector-toggle', '1');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', `${id}-panel`);
      toggle.innerHTML = '<span class="sawerna-single-product__feature-header"><span class="sawerna-single-product__feature-title-wrap"><span class="sawerna-single-product__feature-title"></span></span><span class="sawerna-single-product__feature-arrow" aria-hidden="true"></span></span>'
        + '<span class="sawerna-single-product__feature-body"><span class="sawerna-single-product__feature-icon sawerna-single-product__selector-preview" data-selector-preview="1" aria-hidden="true"></span>'
        + '<span class="sawerna-single-product__feature-content"><span class="sawerna-single-product__feature-value" data-selector-value="1"></span><span class="sawerna-single-product__feature-detail" data-selector-detail="1"></span></span></span>';
      const titleEl = toggle.querySelector('.sawerna-single-product__feature-title');
      titleEl.id = `${id}-title`;
      titleEl.textContent = title;
      if (arrowImg) {
        toggle.querySelector('.sawerna-single-product__feature-arrow').appendChild(arrowImg.cloneNode(true));
      }

      const panel = document.createElement('div');
      panel.className = 'sawerna-single-product__option-panel';
      panel.id = `${id}-panel`;
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-labelledby', `${id}-title`);
      panel.setAttribute('data-selector-panel-for', key);
      panel.setAttribute('data-attribute-name', key);
      panel.hidden = true;

      const hint = document.createElement('p');
      hint.className = 'sawerna-single-product__option-hint';
      hint.id = `${id}-hint`;
      hint.setAttribute('data-selector-hint', '1');
      hint.setAttribute('role', 'status');
      hint.hidden = true;

      const optionsDiv = document.createElement('div');
      optionsDiv.className = `sawerna-single-product__selector-options sawerna-single-product__selector-options--${swatchType}`;

      panel.appendChild(hint);
      panel.appendChild(optionsDiv);
      row.appendChild(toggle);
      row.appendChild(panel);

      return { row, optionsDiv };
    };

    // ThemeHigh EPO: build option rows from the plugin's inline table.
    if (thwepoTable && featuresEl) {
      // Rows we successfully convert into swatch selectors; only these get hidden
      // from the original table. Everything else (select, text, multiselect, …)
      // stays visible and renders normally below the variation selectors.
      const convertedRows = [];

      Array.from(thwepoTable.querySelectorAll('tr[data-type]')).forEach((tr) => {
        const firstInput = tr.querySelector('input.thwepo-input-field');
        if (!firstInput) return;

        const groupName = firstInput.getAttribute('name') || '';
        if (!groupName) return;

        const labelEl = tr.querySelector('.label-tag');
        const label = labelEl ? labelEl.textContent.replace(/\*/g, '').trim() : groupName;
        const attributeKey = `thwepo_${groupName}`;
        const type = tr.getAttribute('data-type') || '';
        const swatchType = type === 'imagegroup' ? 'image' : 'label';
        const required = tr.classList.contains('validate-required')
          || Boolean(tr.querySelector('.validate-required, input[required], abbr.required, .required'));
        const plainLabel = label.replace(/:$/, '');
        const { row, optionsDiv } = createRowShell({
          key: attributeKey,
          title: `${plainLabel}:`,
          label: plainLabel,
          missingText: fillPlaceholders(t('missingButton', 'Vali %s'), [lowerFirst(plainLabel)]),
          required,
          swatchType,
        });
        row.setAttribute('data-thwepo-group', groupName);

        Array.from(tr.querySelectorAll('.thwepo-image-group-item, .thwepo-color-palette-item, .thwepo-label-swatch-item, label.thwepo-radio-input-field, .thwepof-option-item, .thwepo-option-wrap')).forEach((item) => {
          const input = item.querySelector('input.thwepo-input-field');
          if (!input) return;

          const value = input.value || '';
          const optLabelEl = item.querySelector('.thwepo-image-label, .thwepo-color-label, .thwepo-radio-label-swatch, .thwepo-label, .thwepof-label');
          const optLabel = optLabelEl ? optLabelEl.textContent.trim() : (item.querySelector('span') ? item.querySelector('span').textContent.trim() : value);
          const imgEl = item.querySelector('img.thwepo-image-box');
          const imgSrc = imgEl ? (imgEl.getAttribute('src') || '') : '';
          const colorBoxEl = item.querySelector('.thwepo-color-box');
          const optColor = colorBoxEl ? (colorBoxEl.style.background || colorBoxEl.style.backgroundColor || '') : '';

          const optPrice = input.getAttribute('data-price') || '';
          const optPriceType = input.getAttribute('data-price-type') || '';
          const optPriceSymbol = (typeof thwepo_public_var !== 'undefined' && thwepo_public_var.price_symbol) ? thwepo_public_var.price_symbol : '';
          let optPriceLabel = '';
          if (optPrice && optPriceType && optPriceType !== 'none') {
            const priceNum = parseFloat(optPrice);
            if (!isNaN(priceNum) && priceNum !== 0) {
              const sign = priceNum > 0 ? '+' : '';
              optPriceLabel = sign + optPriceSymbol + Math.abs(priceNum).toFixed(2);
            }
          }

          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = 'sawerna-single-product__selector-option';
          optBtn.setAttribute('data-selector-option', '1');
          optBtn.setAttribute('data-thwepo-option', '1');
          optBtn.setAttribute('data-thwepo-group', groupName);
          optBtn.setAttribute('data-attribute-name', attributeKey);
          optBtn.setAttribute('data-attribute-key', attributeKey);
          optBtn.setAttribute('data-option-value', value);
          optBtn.setAttribute('data-option-label', optLabel);
          optBtn.setAttribute('data-option-detail', optPriceLabel);
          optBtn.setAttribute('data-option-price', optPrice);
          optBtn.setAttribute('data-option-color', optColor);
          optBtn.setAttribute('data-option-image', imgSrc);
          optBtn.setAttribute('data-swatch-type', swatchType);
          optBtn.setAttribute('aria-pressed', 'false');

          if (imgSrc) {
            const mediaSpan = document.createElement('span');
            mediaSpan.className = 'sawerna-single-product__selector-option-media';
            const img = document.createElement('img');
            img.className = 'sawerna-single-product__selector-option-img';
            img.src = imgSrc;
            img.alt = '';
            mediaSpan.appendChild(img);
            optBtn.appendChild(mediaSpan);
          }

          const copySpan = document.createElement('span');
          copySpan.className = 'sawerna-single-product__selector-option-copy';
          const labelNode = document.createElement('span');
          labelNode.className = 'sawerna-single-product__selector-option-label';
          labelNode.textContent = optLabel;
          copySpan.appendChild(labelNode);
          if (optPriceLabel) {
            const priceNode = document.createElement('span');
            priceNode.className = 'sawerna-single-product__selector-option-detail';
            priceNode.textContent = optPriceLabel;
            copySpan.appendChild(priceNode);
          }
          optBtn.appendChild(copySpan);

          optionsDiv.appendChild(optBtn);
        });

        // Only convert rows that actually produced swatch options. Rows with no
        // matching option items (select, text, textarea, multiselect, …) are left
        // untouched so they render normally in the table below the selectors.
        if (optionsDiv.children.length === 0) return;

        if (pendingFabricCard && pendingFabricCard.hidden && (label.toLowerCase().includes('kang') || groupName.toLowerCase().includes('kang'))) {
          featuresEl.insertBefore(row, pendingFabricCard);
          row.classList.add('has-fabric-card');
          pendingFabricCard.hidden = false;
          pendingFabricCard.removeAttribute('data-fabric-card-pending');
        } else if (pendingFabricCard && pendingFabricCard.hidden) {
          featuresEl.insertBefore(row, pendingFabricCard);
        } else {
          featuresEl.appendChild(row);
        }
        convertedRows.push(tr);
      });

      // Hide the THWEPO price table rendered as a sibling (visible once price_field is active).
      const thwepoPriceTable = thwepoTable.parentElement
        ? thwepoTable.parentElement.querySelector('.thwepo-price-table')
        : null;
      if (thwepoPriceTable) {
        thwepoPriceTable.style.setProperty('display', 'none', 'important');
        thwepoPriceTable.setAttribute('aria-hidden', 'true');
      }

      // Hide only the rows we converted into swatch selectors.
      convertedRows.forEach((tr) => {
        tr.style.setProperty('display', 'none', 'important');
        tr.setAttribute('aria-hidden', 'true');
      });

      // If every row was converted, hide the now-empty table; otherwise keep it
      // visible so the remaining (non-swatch) fields render regularly.
      const remainingRows = thwepoTable.querySelectorAll('tr[data-type]:not([aria-hidden="true"])');
      if (remainingRows.length === 0) {
        thwepoTable.style.setProperty('display', 'none', 'important');
        thwepoTable.setAttribute('aria-hidden', 'true');
      } else {
        thwepoTable.classList.add('sawerna-single-product__thwepo-extra');
      }
    }

    // --- THWEPO live price update ---
    // Track selected extra prices per group so we can update the displayed product price.
    const thwepoExtraPrices = new Map(); // attributeKey -> numeric extra price
    let thwepoVariationDisplayPrice = 0; // set from WC found_variation; this is the inclusive display price

    const getThwepoBasePrice = () => {
      // Best source: stored from WC found_variation (variation.display_price is the customer-facing price).
      if (thwepoVariationDisplayPrice > 0) return thwepoVariationDisplayPrice;
      // Fallback: read from the visible price element, prefer <ins> for sale prices.
      const containers = [
        document.querySelector('[data-single-product-price="1"]'),
        document.querySelector('.woocommerce-variation-price .price'),
        document.querySelector('.summary > .price'),
      ];
      for (const container of containers) {
        if (!container) continue;
        const insEl = container.querySelector('ins .woocommerce-Price-amount');
        const anyEl = insEl || container.querySelector('.woocommerce-Price-amount');
        if (!anyEl) continue;
        const val = parseFloat(anyEl.textContent.replace(/[^\d,]/g, '').replace(',', '.'));
        if (val > 0) return val;
      }
      return 0;
    };

    const formatThwepoPrice = (amount) => {
      const pd = typeof thwepo_public_var !== 'undefined' ? thwepo_public_var.price_data : null;
      const decimals = pd ? (parseInt(pd.decimals, 10) || 2) : 2;
      const decSep = pd ? (pd.decimal_separator || ',') : ',';
      const thouSep = pd ? (pd.thousand_separator !== undefined ? pd.thousand_separator : ' ') : ' ';
      const symbol = pd ? (pd.currency_symbol || '€') : '€';
      const fmt = pd ? (pd.price_format || '%2$s %1$s') : '%2$s %1$s';
      const fixed = amount.toFixed(decimals);
      const parts = fixed.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thouSep);
      const numStr = parts.join(decSep);
      return fmt.replace('%1$s', `<span class="woocommerce-Price-currencySymbol">${symbol}</span>`).replace('%2$s', numStr);
    };

    const updateThwepoDisplayPrice = () => {
      const extra = Array.from(thwepoExtraPrices.values()).reduce((s, v) => s + v, 0);
      const base = getThwepoBasePrice();

      // This theme uses [data-single-product-price="1"] for the custom price display.
      const priceContainer = document.querySelector('[data-single-product-price="1"]')
        || document.querySelector('.woocommerce-variation-price .price')
        || document.querySelector('.summary > .price');
      if (!priceContainer) return;

      if (extra === 0 || !base) {
        if (priceContainer.dataset.thwepoBaseHtml) {
          priceContainer.innerHTML = priceContainer.dataset.thwepoBaseHtml;
          delete priceContainer.dataset.thwepoBaseHtml;
        }
        return;
      }

      if (!priceContainer.dataset.thwepoBaseHtml) {
        priceContainer.dataset.thwepoBaseHtml = priceContainer.innerHTML;
      }

      priceContainer.innerHTML = `<span class="woocommerce-Price-amount amount"><bdi>${formatThwepoPrice(base + extra)}</bdi></span>`;
    };

    // When WC updates the variation price, capture display_price and reset our stored baseline.
    if (window.jQuery && variationForm) {
      window.jQuery(variationForm).on('found_variation', (e, variation) => {
        thwepoVariationDisplayPrice = variation ? (parseFloat(variation.display_price) || 0) : 0;
        const pc = document.querySelector('[data-single-product-price="1"]');
        if (pc) delete pc.dataset.thwepoBaseHtml;
        window.setTimeout(updateThwepoDisplayPrice, 50);
      }).on('reset_data', () => {
        thwepoVariationDisplayPrice = 0;
        const pc = document.querySelector('[data-single-product-price="1"]');
        if (pc) delete pc.dataset.thwepoBaseHtml;
      });
    }

    // In case found_variation already fired before our handler was registered, read from the DOM now.
    if (!thwepoVariationDisplayPrice) {
      const pc = document.querySelector('[data-single-product-price="1"]');
      if (pc) {
        const insEl = pc.querySelector('ins .woocommerce-Price-amount') || pc.querySelector('.woocommerce-Price-amount');
        if (insEl) {
          const parsed = parseFloat(insEl.textContent.replace(/[^\d,]/g, '').replace(',', '.'));
          if (parsed > 0) thwepoVariationDisplayPrice = parsed;
        }
      }
    }

    // --- THWEPO leftover (non-swatch) fields: reflect their extra price in the display ---
    // Swatch options feed thwepoExtraPrices via their click handler; the visible
    // native fields (select, multiselect, text, number, textarea, remaining
    // radios/checkboxes) hook into the same Map so the displayed price updates
    // exactly like the variation-tab options do.
    const thwepoExtraTable = document.querySelector('.sawerna-single-product__purchase table.extra-options');
    if (thwepoExtraTable) {
      const readPrice = (el) => {
        const type = el.getAttribute('data-price-type') || '';
        if (!type || type === 'none') return 0;
        const price = parseFloat(el.getAttribute('data-price') || '0');
        if (isNaN(price)) return 0;
        if (type === 'percentage' || type === 'percentage_inc') {
          return getThwepoBasePrice() * (price / 100);
        }
        return price;
      };

      const computeRowExtra = (row) => {
        let extra = 0;

        // Select / multiselect — sum every selected option's price.
        row.querySelectorAll('select').forEach((select) => {
          Array.from(select.selectedOptions).forEach((opt) => { extra += readPrice(opt); });
        });

        // Any remaining radios / checkboxes.
        row.querySelectorAll('input[type="radio"]:checked, input[type="checkbox"]:checked').forEach((input) => {
          extra += readPrice(input);
        });

        // Free-form inputs — charged only when the user entered a value.
        row.querySelectorAll('input[type="text"], input[type="number"], textarea').forEach((input) => {
          const type = input.getAttribute('data-price-type') || '';
          if (!type || type === 'none') return;
          const val = (input.value || '').trim();
          if (!val) return;
          const price = parseFloat(input.getAttribute('data-price') || '0');
          if (isNaN(price)) return;
          const unit = parseFloat(input.getAttribute('data-price-unit') || '0');
          if (unit > 0) {
            const num = parseFloat(val.replace(',', '.'));
            extra += isNaN(num) ? 0 : (num / unit) * price; // per-unit pricing
          } else {
            extra += price; // flat charge for filling the field
          }
        });

        return extra;
      };

      Array.from(thwepoExtraTable.querySelectorAll('tr[data-type]:not([aria-hidden="true"])')).forEach((row, index) => {
        const key = `thwepo_extra_${index}`;
        const sync = () => {
          thwepoExtraPrices.set(key, computeRowExtra(row));
          updateThwepoDisplayPrice();
        };
        row.addEventListener('change', sync);
        row.addEventListener('input', sync);
        sync(); // initialise from any pre-selected defaults
      });
    }

    const rows = Array.from(selectorsRoot.querySelectorAll('[data-selector-row="1"]'));
    const interactiveRows = rows.filter((row) => row.querySelector('[data-selector-toggle="1"]'));
    let guidanceActive = false;

    const getSelect = (attributeName) => {
      if (!form || !attributeName) {
        return null;
      }

      return form.querySelector(`select[name="${CSS.escape(attributeName)}"]`);
    };

    const isThwepoRow = (row) => row.hasAttribute('data-thwepo-group');
    const getThwepoInputs = (row) => {
      const groupName = row.getAttribute('data-thwepo-group') || '';
      return thwepoTable && groupName
        ? Array.from(thwepoTable.querySelectorAll(`input.thwepo-input-field[name="${CSS.escape(groupName)}"]`))
        : [];
    };

    const getRowValue = (row) => {
      if (isThwepoRow(row)) {
        const checked = getThwepoInputs(row).find((input) => input.checked);
        return checked ? checked.value || '' : '';
      }

      const select = getSelect(row.getAttribute('data-attribute-name') || '');
      return select ? select.value || '' : '';
    };

    const getOptionButton = (row, value) => {
      if (!value) {
        return null;
      }

      return row.querySelector(`[data-selector-option="1"][data-option-value="${CSS.escape(value)}"]`);
    };

    const getRowLabel = (row) => lowerFirst(row.getAttribute('data-attribute-label') || '');
    const getMissingText = (row) => row.getAttribute('data-missing-text')
      || fillPlaceholders(t('missingButton', 'Vali %s'), [getRowLabel(row)]);

    // Escape values read from data attributes before placing them in HTML attributes.
    const escAttr = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const buildPreviewMarkup = (button) => {
      if (!button) {
        return '';
      }

      const type = button.getAttribute('data-swatch-type') || 'label';
      const image = escAttr(button.getAttribute('data-option-image') || '');
      const color = escAttr(button.getAttribute('data-option-color') || '');

      if (type === 'image' && image) {
        return `<img src="${image}" alt="">`;
      }

      if (type === 'color' && color) {
        return `<span class="sawerna-single-product__selector-preview-color" style="background-color:${color};"></span>`;
      }

      // Size options (e.g. 140x200) carry a bed/sofa glyph drawn by swatches.js; reuse it.
      const sizeGlyph = button.querySelector('.sawerna-single-product__size-glyph');
      if (sizeGlyph) {
        return sizeGlyph.outerHTML;
      }

      const icon = button.querySelector('.sawerna-single-product__selector-option-icon');
      return icon ? icon.innerHTML : '';
    };

    // Missing = required by WooCommerce (every variation attribute) or a required THWEPO field, in display order.
    const isRowMissing = (row) => {
      if (getRowValue(row)) {
        return false;
      }

      if (isThwepoRow(row)) {
        return row.getAttribute('data-required-choice') === '1';
      }

      return Boolean(getSelect(row.getAttribute('data-attribute-name') || ''));
    };

    const getMissingRow = () => rows.find(isRowMissing) || null;

    const getVariationId = () => {
      const field = form ? form.querySelector('input[name="variation_id"], input.variation_id') : null;
      const id = field ? parseInt(field.value || '0', 10) : 0;
      return id > 0 ? id : null;
    };

    const updateOptionAvailability = (row) => {
      if (isThwepoRow(row)) {
        return;
      }

      const select = getSelect(row.getAttribute('data-attribute-name') || '');
      if (!select) {
        return;
      }

      // WooCommerce removes options that no variation combines with the other choices
      // ("unattached") and disables options that exist but cannot be bought.
      const present = new Map();
      Array.from(select.options).forEach((option) => {
        if (option.value) {
          present.set(option.value, !option.disabled);
        }
      });

      row.querySelectorAll('[data-selector-option="1"]').forEach((button) => {
        const value = button.getAttribute('data-option-value') || '';
        const isPresent = present.has(value);
        const isDisabled = isPresent && !present.get(value);
        button.disabled = isDisabled;
        button.classList.toggle('is-disabled', isDisabled);
        // Not combinable with the other choices: still clickable, the other choices adapt.
        button.classList.toggle('is-unavailable', !isPresent && present.size > 0);
      });
    };

    const renderRow = (row) => {
      const value = getRowValue(row);
      const selected = getOptionButton(row, value);
      const valueNode = row.querySelector('[data-selector-value="1"]');
      const detailNode = row.querySelector('[data-selector-detail="1"]');
      const previewNode = row.querySelector('[data-selector-preview="1"]');

      updateOptionAvailability(row);

      if (row.hasAttribute('data-single-value')) {
        return;
      }

      row.classList.toggle('is-empty', !selected);
      if (valueNode) {
        valueNode.textContent = selected ? selected.getAttribute('data-option-label') || '' : '';
      }
      if (detailNode) {
        detailNode.textContent = selected ? selected.getAttribute('data-option-detail') || '' : '';
      }
      if (previewNode) {
        previewNode.innerHTML = selected ? buildPreviewMarkup(selected) : '';
      }

      row.querySelectorAll('[data-selector-option="1"]').forEach((button) => {
        const isActive = button === selected;
        button.classList.toggle('is-selected', isActive);
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      if (selected) {
        setHint(row, false);
      }
    };

    const setHint = (row, show) => {
      const hint = row.querySelector('[data-selector-hint="1"]');
      const panel = row.querySelector('[data-selector-panel-for]');
      if (!hint) {
        return;
      }

      row.classList.toggle('has-hint', show);
      if (show) {
        hint.textContent = fillPlaceholders(t('missingHint', 'Palun vali %s, et toode ostukorvi lisada.'), [getRowLabel(row)]);
        hint.hidden = false;
        if (panel) {
          panel.setAttribute('aria-describedby', hint.id);
        }
      } else {
        hint.hidden = true;
        hint.textContent = '';
        if (panel) {
          panel.removeAttribute('aria-describedby');
        }
      }
    };

    const setRowOpen = (row, open) => {
      const toggle = row.querySelector('[data-selector-toggle="1"]');
      const panel = row.querySelector('[data-selector-panel-for]');
      if (!toggle || !panel) {
        return;
      }

      panel.hidden = !open;
      row.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    const setStatus = (text) => {
      if (!statusEl) {
        return;
      }

      statusEl.textContent = text || '';
      statusEl.hidden = !text;
    };

    const scrollToRow = (row) => {
      row.scrollIntoView({ block: 'start', behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
    };

    const focusRowOptions = (row) => {
      const target = row.querySelector('[data-selector-option="1"].is-selected:not(:disabled)')
        || row.querySelector('[data-selector-option="1"]:not(:disabled)')
        || row.querySelector('[data-selector-toggle="1"]');
      if (target) {
        target.focus({ preventScroll: true });
      }
    };

    // ---- Add to cart button text + selection contract -------------------------------------
    const addToCartButton = form ? form.querySelector('.single_add_to_cart_button') : null;
    const defaultButtonText = addToCartButton ? (addToCartButton.textContent || '').trim() : '';

    const getState = () => {
      const missing = getMissingRow();
      const variationId = getVariationId();
      const selections = {};

      rows.forEach((row) => {
        const key = row.getAttribute('data-attribute-key') || '';
        const value = getRowValue(row);
        if (!key || !value) {
          return;
        }

        const button = getOptionButton(row, value);
        const valueNode = row.querySelector('[data-selector-value="1"]');
        selections[key] = button
          ? button.getAttribute('data-option-label') || value
          : (valueNode && valueNode.textContent.trim()) || value;
      });

      // WooCommerce marks a found but unbuyable variation (e.g. out of stock) as unavailable.
      const unavailable = Boolean(addToCartButton && addToCartButton.classList.contains('wc-variation-is-unavailable'));

      return {
        complete: !missing && !unavailable && (!form || Boolean(variationId)),
        missingLabel: missing ? getRowLabel(missing) : null,
        missingKey: missing ? missing.getAttribute('data-attribute-key') || null : null,
        missingText: missing ? getMissingText(missing) : null,
        variationId,
        priceHtml: topPrice ? topPrice.innerHTML.trim() || null : null,
        selections,
      };
    };

    const syncButtonText = (state) => {
      if (!addToCartButton || !defaultButtonText) {
        return;
      }

      // The missing-choice text on the button can be switched off in the admin (missingHint).
      // wp_localize_script() sends false as '' and true as '1'.
      const hintSetting = window.sawernaSingleProduct ? window.sawernaSingleProduct.missingHint : undefined;
      const hintEnabled = hintSetting === undefined || (hintSetting !== '' && hintSetting !== false && hintSetting !== '0');
      const missingText = hintEnabled ? state.missingText : null;
      const text = missingText || defaultButtonText;
      if (addToCartButton.textContent.trim() !== text) {
        addToCartButton.textContent = text;
      }
      addToCartButton.classList.toggle('is-selection-needed', Boolean(missingText));
    };

    let lastEmitted = '';
    const emitTarget = form || purchaseForm;
    const emitSelection = (force = false) => {
      const state = getState();
      syncButtonText(state);
      if (state.complete) {
        setStatus('');
      }

      const serialized = JSON.stringify(state);
      if ((!force && serialized === lastEmitted) || !emitTarget) {
        return;
      }

      lastEmitted = serialized;
      emitTarget.dispatchEvent(new CustomEvent('sawerna:selection-change', { bubbles: true, detail: state }));
    };

    let renderTimer = null;
    const renderAll = () => {
      if (renderTimer) {
        window.clearTimeout(renderTimer);
      }

      // Let WooCommerce and the price/badge handlers finish first.
      renderTimer = window.setTimeout(() => {
        renderTimer = null;
        rows.forEach(renderRow);
        emitSelection();
      }, 0);
    };

    const focusMissing = () => {
      const missing = getMissingRow();
      if (!missing) {
        if (form && !getVariationId()) {
          setStatus(t('unavailableHint', 'See valikute kombinatsioon pole saadaval. Palun vali teine variant.'));
          if (statusEl) {
            statusEl.scrollIntoView({ block: 'center', behavior: prefersReducedMotion.matches ? 'auto' : 'smooth' });
          }
        }
        return;
      }

      guidanceActive = true;
      setRowOpen(missing, true);
      setHint(missing, true);
      scrollToRow(missing);
      focusRowOptions(missing);
    };

    // ---- Choosing an option -----------------------------------------------------------------
    const setSelectValue = (select, value) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    const hasEnabledOption = (select, value) => Array.from(select.options).some((option) => option.value === value && !option.disabled);

    const chooseVariationValue = (row, value) => {
      const select = getSelect(row.getAttribute('data-attribute-name') || '');
      if (!select) {
        return;
      }

      if (hasEnabledOption(select, value)) {
        setSelectValue(select, value);
        return;
      }

      // The value does not combine with the other choices: clear them, apply this one,
      // then restore every previous choice that still fits (or the first fitting option).
      const others = rows
        .filter((other) => other !== row && !isThwepoRow(other))
        .map((other) => ({ row: other, select: getSelect(other.getAttribute('data-attribute-name') || '') }))
        .filter((item) => item.select);
      const previous = new Map(others.map((item) => [item.select, item.select.value]));

      others.forEach((item) => {
        item.select.value = '';
      });
      setSelectValue(select, value);

      // Apply a value to another attribute only if the clicked value survives it.
      const tryValue = (item, candidate) => {
        setSelectValue(item.select, candidate);
        if (select.value === value) {
          return true;
        }

        setSelectValue(item.select, '');
        if (select.value !== value) {
          setSelectValue(select, value);
        }
        return false;
      };

      others.forEach((item) => {
        const before = previous.get(item.select) || '';
        if (before && hasEnabledOption(item.select, before) && tryValue(item, before)) {
          return;
        }

        if (item.row.getAttribute('data-required-choice') === '1') {
          return;
        }

        const candidates = Array.from(item.select.options).filter((option) => option.value && !option.disabled).map((option) => option.value);
        candidates.some((candidate) => tryValue(item, candidate));
      });
    };

    const chooseThwepoValue = (row, value) => {
      const input = getThwepoInputs(row).find((candidate) => candidate.value === value);
      if (!input) {
        return;
      }

      input.checked = true;
      // Use jQuery trigger so THWEPO's price calculation handlers fire reliably.
      if (window.jQuery) {
        window.jQuery(input).trigger('change');
      } else {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }

      const button = getOptionButton(row, value);
      const rawPrice = button ? parseFloat(button.getAttribute('data-option-price') || '0') : 0;
      thwepoExtraPrices.set(row.getAttribute('data-attribute-key') || '', isNaN(rawPrice) ? 0 : rawPrice);
      updateThwepoDisplayPrice();
    };

    selectorsRoot.addEventListener('click', (event) => {
      const toggle = event.target.closest('[data-selector-toggle="1"]');
      if (toggle && selectorsRoot.contains(toggle)) {
        const row = toggle.closest('[data-selector-row="1"]');
        if (row) {
          setRowOpen(row, toggle.getAttribute('aria-expanded') !== 'true');
        }
        return;
      }

      const button = event.target.closest('[data-selector-option="1"]');
      if (!button || button.disabled || !selectorsRoot.contains(button)) {
        return;
      }

      const row = button.closest('[data-selector-row="1"]');
      const value = button.getAttribute('data-option-value') || '';
      if (!row) {
        return;
      }

      if (isThwepoRow(row)) {
        chooseThwepoValue(row, value);
      } else {
        chooseVariationValue(row, value);
      }

      rows.forEach(renderRow);
      setRowOpen(row, false);
      const toggleButton = row.querySelector('[data-selector-toggle="1"]');
      if (toggleButton) {
        toggleButton.focus({ preventScroll: true });
      }

      const next = getMissingRow();
      if (next && next !== row) {
        setRowOpen(next, true);
        if (guidanceActive) {
          setHint(next, true);
          scrollToRow(next);
          focusRowOptions(next);
        }
      } else if (!next) {
        guidanceActive = false;
      }

      renderAll();
    });

    // Missing choice: no alert(), point the customer to the row instead. Capture phase runs
    // before WooCommerce's delegated jQuery handler (which would show the alert).
    if (form) {
      let pendingAdd = false;
      form.addEventListener('click', (event) => {
        const button = event.target.closest('.single_add_to_cart_button');
        if (!button || !form.contains(button)) {
          return;
        }

        const state = getState();
        if (state.complete && !button.classList.contains('disabled')) {
          return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        if (!state.complete) {
          focusMissing();
          return;
        }

        // Variation found, but WooCommerce enables the button ~300 ms later: add once it does.
        if (!pendingAdd && window.jQuery) {
          pendingAdd = true;
          window.jQuery(form).one('show_variation reset_data', (showEvent) => {
            window.setTimeout(() => {
              pendingAdd = false;
              if (showEvent.type === 'show_variation' && getState().complete && !button.classList.contains('disabled')) {
                button.click();
              }
            }, 0);
          });
        }
      }, true);

      form.addEventListener('submit', (event) => {
        if (getState().complete) {
          return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        focusMissing();
      }, true);

      form.addEventListener('change', renderAll);
      if (window.jQuery) {
        window.jQuery(form).on('woocommerce_update_variation_values found_variation reset_data hide_variation show_variation wc_variation_form', renderAll);
      }
    }

    if (thwepoTable) {
      thwepoTable.addEventListener('change', renderAll);
    }

    // THWEPO swatch fields: keep the field's own default, otherwise preselect the first option.
    rows.filter(isThwepoRow).forEach((row) => {
      if (getRowValue(row)) {
        const value = getRowValue(row);
        const button = getOptionButton(row, value);
        const rawPrice = button ? parseFloat(button.getAttribute('data-option-price') || '0') : 0;
        thwepoExtraPrices.set(row.getAttribute('data-attribute-key') || '', isNaN(rawPrice) ? 0 : rawPrice);
        return;
      }

      const first = row.querySelector('[data-selector-option="1"]:not(:disabled)');
      if (first) {
        chooseThwepoValue(row, first.getAttribute('data-option-value') || '');
      }
    });
    updateThwepoDisplayPrice();

    // swatches.js may draw the size glyphs after this script ran; refresh the previews then.
    document.addEventListener('sawerna:size-glyphs-ready', renderAll);

    // Initial state: first missing row open, otherwise the first row.
    rows.forEach(renderRow);
    const initialRow = getMissingRow() || interactiveRows[0] || null;
    if (initialRow && interactiveRows.includes(initialRow)) {
      setRowOpen(initialRow, true);
    }
    selectorsRoot.classList.add('is-enhanced');
    renderAll();
    // WooCommerce initialises the form ~100 ms after DOM ready; send the settled state once more
    // (forced) so listeners registered by later scripts get it too.
    window.setTimeout(() => {
      rows.forEach(renderRow);
      emitSelection(true);
    }, 400);

    selectionApi = { focusMissing, getState };
  }

  // Products without option rows (simple products): same contract, always complete.
  if (!selectionApi && purchaseForm) {
    const getSimpleState = () => ({
      complete: true,
      missingLabel: null,
      missingKey: null,
      missingText: null,
      variationId: null,
      priceHtml: topPrice ? topPrice.innerHTML.trim() || null : null,
      selections: {},
    });
    selectionApi = { focusMissing: () => {}, getState: getSimpleState };
    const emitSimple = () => purchaseForm.dispatchEvent(new CustomEvent('sawerna:selection-change', { bubbles: true, detail: getSimpleState() }));
    if (document.readyState === 'complete') {
      window.setTimeout(emitSimple, 0);
    } else {
      document.addEventListener('DOMContentLoaded', () => window.setTimeout(emitSimple, 0), { once: true });
    }
  }

  if (selectionApi) {
    window.SawernaProductSelection = selectionApi;
  }

  const gallery = document.querySelector('[data-single-product-gallery="1"]');
  if (gallery) {
    const mobileLightboxQuery = window.matchMedia('(max-width: 767px)');
    const main = gallery.querySelector('[data-gallery-main="1"]');
    const thumbsContainer = gallery.querySelector('[data-gallery-thumbs="1"]');
    const mainPrevButton = gallery.querySelector('[data-gallery-main-nav="prev"]');
    const mainNextButton = gallery.querySelector('[data-gallery-main-nav="next"]');
    const galleryCount = gallery.querySelector('[data-gallery-count="1"]');
    const galleryCountText = gallery.querySelector('[data-gallery-count-text="1"]');
    const galleryProgress = gallery.querySelector('[data-gallery-progress="1"]');
    let thumbs = Array.from(gallery.querySelectorAll('[data-gallery-thumb="1"]'));
    const lightbox = gallery.querySelector('[data-gallery-lightbox="1"]');
    const lightboxImage = lightbox ? lightbox.querySelector('[data-gallery-lightbox-image]') : null;
    const lightboxThumbTrack = lightbox ? lightbox.querySelector('.sawerna-single-product__lightbox-thumbs') : null;
    let lightboxThumbs = lightbox ? Array.from(lightbox.querySelectorAll('[data-gallery-lightbox-thumb="1"]')) : [];
    // Variation galleries (variation.sawerna_gallery) rebuild the thumbnails; the product's own set is kept for reset.
    const originalThumbsHtml = thumbsContainer ? thumbsContainer.innerHTML : '';
    const lightboxThumbTrackEl = lightbox ? lightbox.querySelector('.sawerna-single-product__lightbox-thumbs') : null;
    const originalLightboxThumbsHtml = lightboxThumbTrackEl ? lightboxThumbTrackEl.innerHTML : '';
    const thumbImageSizes = '(max-width: 767px) 44px, 100px';
    let galleryKey = 'product';
    const closeButton = lightbox ? lightbox.querySelector('[data-gallery-close="1"]') : null;
    const prevButton = lightbox ? lightbox.querySelector('[data-gallery-nav="prev"]') : null;
    const nextButton = lightbox ? lightbox.querySelector('[data-gallery-nav="next"]') : null;
    let transitionTimer = null;
    let pendingImageRequest = 0;
    let activeIndex = thumbs.findIndex((thumb) => thumb.classList.contains('is-active'));
    const defaultIndex = activeIndex >= 0 ? activeIndex : 0;
    let temporaryVariationImage = null;
    let temporaryLightboxThumb = null;
    let lightboxActiveIndex = activeIndex >= 0 ? activeIndex : 0;

    const applyImageSource = (image, fullSrc, fullSrcset, fullSizes, alt) => {
      if (!image || !fullSrc) {
        return;
      }

      image.src = fullSrc;
      image.alt = alt;

      if (fullSrcset) {
        image.srcset = fullSrcset;
      } else {
        image.removeAttribute('srcset');
      }

      if (fullSizes) {
        image.sizes = fullSizes;
      } else {
        image.removeAttribute('sizes');
      }
    };

    const createLightboxItemFromThumb = (thumb) => ({
      fullSrc: thumb.getAttribute('data-full-src') || '',
      fullSrcset: thumb.getAttribute('data-full-srcset') || '',
      fullSizes: thumb.getAttribute('data-full-sizes') || '',
      alt: thumb.getAttribute('data-alt') || '',
      type: 'gallery',
    });

    const getLightboxItems = () => {
      const items = thumbs.map(createLightboxItemFromThumb);

      if (temporaryVariationImage && temporaryVariationImage.fullSrc) {
        return [
          {
            fullSrc: temporaryVariationImage.fullSrc,
            fullSrcset: temporaryVariationImage.fullSrcset || '',
            fullSizes: temporaryVariationImage.fullSizes || mainGallerySizes,
            alt: temporaryVariationImage.alt || '',
            type: 'variation',
          },
          ...items,
        ];
      }

      return items;
    };

    const ensureTemporaryLightboxThumb = () => {
      if (!lightboxThumbTrack || !temporaryVariationImage || !temporaryVariationImage.fullSrc) {
        if (temporaryLightboxThumb) {
          temporaryLightboxThumb.remove();
          temporaryLightboxThumb = null;
        }
        return;
      }

      if (!temporaryLightboxThumb) {
        temporaryLightboxThumb = document.createElement('button');
        temporaryLightboxThumb.type = 'button';
        temporaryLightboxThumb.className = 'sawerna-single-product__lightbox-thumb sawerna-single-product__lightbox-thumb--variation';
        temporaryLightboxThumb.setAttribute('data-gallery-lightbox-temp', '1');
        temporaryLightboxThumb.setAttribute('aria-pressed', 'false');
        lightboxThumbTrack.prepend(temporaryLightboxThumb);
      }

      const temporaryThumbImg = document.createElement('img');
      temporaryThumbImg.src = temporaryVariationImage.fullSrc;
      temporaryThumbImg.alt = temporaryVariationImage.alt || '';
      temporaryThumbImg.loading = 'lazy';
      temporaryThumbImg.decoding = 'async';
      temporaryLightboxThumb.replaceChildren(temporaryThumbImg);
    };

    const syncLightboxImage = (index) => {
      const items = getLightboxItems();
      const item = items[index];

      if (!item || !lightboxImage) {
        return;
      }

      lightboxActiveIndex = index;
      applyImageSource(lightboxImage, item.fullSrc, item.fullSrcset, item.fullSizes, item.alt);

      if (temporaryLightboxThumb) {
        const isActiveTemp = temporaryVariationImage && index === 0;
        temporaryLightboxThumb.classList.toggle('is-active', Boolean(isActiveTemp));
        temporaryLightboxThumb.setAttribute('aria-pressed', isActiveTemp ? 'true' : 'false');
      }

      lightboxThumbs.forEach((thumb, itemIndex) => {
        const offsetIndex = temporaryVariationImage ? itemIndex + 1 : itemIndex;
        const isActive = offsetIndex === index;
        thumb.classList.toggle('is-active', isActive);
        thumb.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    };

    const applyDirectGalleryImage = (imageData = {}) => {
      const mainImage = main ? main.querySelector('img') : null;
      const fullSrc = imageData.full_src || imageData.src || '';
      const fullSrcset = imageData.full_srcset || imageData.srcset || '';
      const fullSizes = mainGallerySizes;
      const alt = imageData.alt || '';

      if (!fullSrc) {
        return;
      }

      temporaryVariationImage = {
        fullSrc,
        fullSrcset,
        fullSizes,
        alt,
      };
      ensureTemporaryLightboxThumb();

      thumbs.forEach((item) => {
        item.classList.remove('is-active');
        item.setAttribute('aria-pressed', 'false');
      });

      lightboxThumbs.forEach((item) => {
        item.classList.remove('is-active');
        item.setAttribute('aria-pressed', 'false');
      });

      if (mainImage) {
        applyImageSource(mainImage, fullSrc, fullSrcset, fullSizes, alt);
        mainImage.classList.remove('is-changing');
      }

      if (lightboxImage) {
        applyImageSource(lightboxImage, fullSrc, fullSrcset, fullSizes, alt);
      }
    };

    const findThumbIndexByVariation = (variation) => {
      if (!variation) {
        return -1;
      }

      const variationImageId = variation.image_id || (variation.image && variation.image.id) || 0;
      const variationFullSrc = variation.image && (variation.image.full_src || variation.image.src) ? (variation.image.full_src || variation.image.src) : '';

      return thumbs.findIndex((thumb) => {
        const thumbImageId = parseInt(thumb.getAttribute('data-image-id') || '0', 10);
        const thumbFullSrc = thumb.getAttribute('data-full-src') || '';

        if (variationImageId && thumbImageId === variationImageId) {
          return true;
        }

        return variationFullSrc && thumbFullSrc === variationFullSrc;
      });
    };

    const syncThumbWindow = (index, immediate = false) => {
      const thumb = thumbs[index];
      if (!thumb || !thumbs.length || !thumbsContainer) {
        return;
      }

      const maxScroll = Math.max(0, thumbsContainer.scrollWidth - thumbsContainer.clientWidth);
      const targetLeft = Math.max(0, thumb.offsetLeft - ((thumbsContainer.clientWidth - thumb.offsetWidth) / 2));
      const left = Math.min(maxScroll, targetLeft);

      if (typeof thumbsContainer.scrollTo === 'function') {
        thumbsContainer.scrollTo({
          left,
          behavior: immediate ? 'auto' : 'smooth',
        });
      } else {
        thumbsContainer.scrollLeft = left;
      }
    };

    const syncImage = (index) => {
      const thumb = thumbs[index];
      if (!thumb) {
        return;
      }

      temporaryVariationImage = null;
      ensureTemporaryLightboxThumb();

      const fullSrc = thumb.getAttribute('data-full-src');
      const fullSrcset = thumb.getAttribute('data-full-srcset') || '';
      const fullSizes = thumb.getAttribute('data-full-sizes') || '';
      const alt = thumb.getAttribute('data-alt') || '';
      const mainImage = main ? main.querySelector('img') : null;

      activeIndex = index;

      thumbs.forEach((item) => {
        item.classList.remove('is-active');
        item.setAttribute('aria-pressed', 'false');
      });

      thumb.classList.add('is-active');
      thumb.setAttribute('aria-pressed', 'true');

      if (mainImage && fullSrc) {
        const preloadImage = new Image();
        const requestId = pendingImageRequest + 1;

        pendingImageRequest = requestId;

        if (fullSrcset) {
          preloadImage.srcset = fullSrcset;
        }

        if (fullSizes) {
          preloadImage.sizes = fullSizes;
        }

        preloadImage.src = fullSrc;

        if (transitionTimer) {
          window.clearTimeout(transitionTimer);
        }

        mainImage.classList.add('is-changing');

        const finishTransition = () => {
          if (requestId !== pendingImageRequest) {
            return;
          }

          applyImageSource(mainImage, fullSrc, fullSrcset, fullSizes, alt);
          transitionTimer = window.setTimeout(() => {
            mainImage.classList.remove('is-changing');
            transitionTimer = null;
          }, 30);
        };

        if (preloadImage.complete) {
          finishTransition();
        } else {
          preloadImage.addEventListener('load', finishTransition, { once: true });
          preloadImage.addEventListener('error', finishTransition, { once: true });
        }
      }

      if (lightboxImage && fullSrc) {
        applyImageSource(lightboxImage, fullSrc, fullSrcset, fullSizes, alt);
      }

      lightboxActiveIndex = index;
      lightboxThumbs.forEach((item, itemIndex) => {
        const isActive = itemIndex === index;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      if (galleryCount) {
        if (galleryCountText) {
          galleryCountText.textContent = `${index + 1}/${thumbs.length}`;
        } else {
          galleryCount.textContent = `${index + 1}/${thumbs.length}`;
        }
      }

      if (galleryProgress && thumbs.length) {
        const progress = ((index + 1) / thumbs.length) * 100;
        galleryProgress.style.width = `${progress}%`;
      }

      syncThumbWindow(index);
    };

    const openLightbox = () => {
      if (!lightbox || mobileLightboxQuery.matches) {
        return;
      }

      lightbox.hidden = false;
      document.body.style.overflow = 'hidden';
      ensureTemporaryLightboxThumb();

      if (temporaryVariationImage && temporaryVariationImage.fullSrc) {
        syncLightboxImage(0);
      } else {
        syncImage(activeIndex >= 0 ? activeIndex : 0);
      }
    };

    const closeLightbox = () => {
      if (!lightbox) {
        return;
      }

      lightbox.hidden = true;
      document.body.style.overflow = '';
    };

    const navigateGallery = (direction) => {
      if (!thumbs.length) {
        return;
      }

      const nextIndex = (activeIndex + direction + thumbs.length) % thumbs.length;
      syncImage(nextIndex);
    };

    const navigateLightbox = (direction) => {
      const items = getLightboxItems();
      if (!items.length) {
        return;
      }

      const nextIndex = (lightboxActiveIndex + direction + items.length) % items.length;
      syncLightboxImage(nextIndex);
    };

    if (thumbsContainer) {
      thumbsContainer.addEventListener('click', (event) => {
        const thumb = event.target.closest('[data-gallery-thumb="1"]');
        const index = thumb ? thumbs.indexOf(thumb) : -1;
        if (index >= 0) {
          syncImage(index);
        }
      });
    }

    const updateGalleryNav = () => {
      const several = thumbs.length > 1;
      [mainPrevButton, mainNextButton, galleryCount].forEach((element) => {
        if (element) {
          element.hidden = !several;
        }
      });
    };

    const buildGalleryButton = (item, className, dataName, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.setAttribute(dataName, '1');
      button.setAttribute('data-image-id', String(item.id || ''));
      button.setAttribute('data-full-src', item.full_src || '');
      button.setAttribute('data-full-srcset', item.full_srcset || '');
      button.setAttribute('data-full-sizes', dataName === 'data-gallery-thumb' ? mainGallerySizes : '100vw');
      button.setAttribute('data-alt', item.alt || '');
      button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
      if (dataName === 'data-gallery-lightbox-thumb') {
        button.setAttribute('data-lightbox-index', String(index));
      }
      if (index === 0) {
        button.classList.add('is-active');
      }
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      if (dataName === 'data-gallery-thumb') {
        img.src = item.thumb_src || item.full_src || '';
        if (item.thumb_srcset) {
          img.srcset = item.thumb_srcset;
          if (thumbImageSizes) {
            img.sizes = thumbImageSizes;
          }
        }
      } else {
        img.src = item.small_src || item.thumb_src || item.full_src || '';
      }
      button.appendChild(img);
      return button;
    };

    // Replace the thumbnails with a variation's images (null = the product's own images).
    const setGalleryItems = (items) => {
      const key = items ? items.map((item) => item.id).join(',') : 'product';
      if (key !== galleryKey) {
        galleryKey = key;
        if (thumbsContainer) {
          if (items) {
            thumbsContainer.replaceChildren(...items.map((item, index) => buildGalleryButton(item, 'sawerna-single-product__thumb', 'data-gallery-thumb', index)));
          } else {
            thumbsContainer.innerHTML = originalThumbsHtml;
          }
          thumbs = Array.from(thumbsContainer.querySelectorAll('[data-gallery-thumb="1"]'));
        }
        if (lightboxThumbTrackEl) {
          if (temporaryLightboxThumb) {
            temporaryLightboxThumb.remove();
            temporaryLightboxThumb = null;
          }
          if (items) {
            lightboxThumbTrackEl.replaceChildren(...items.map((item, index) => buildGalleryButton(item, 'sawerna-single-product__lightbox-thumb', 'data-gallery-lightbox-thumb', index)));
          } else {
            lightboxThumbTrackEl.innerHTML = originalLightboxThumbsHtml;
          }
          lightboxThumbs = Array.from(lightboxThumbTrackEl.querySelectorAll('[data-gallery-lightbox-thumb="1"]'));
        }
        updateGalleryNav();
        gallery.dispatchEvent(new CustomEvent('sawerna:gallery-change', { bubbles: true, detail: { key } }));
      }
      temporaryVariationImage = null;
      syncImage(0);
      syncThumbWindow(0, true);
    };

    if (main) {
      main.addEventListener('click', openLightbox);
    }

    if (mainPrevButton) {
      mainPrevButton.addEventListener('click', (event) => {
        event.stopPropagation();
        navigateGallery(-1);
      });
    }

    if (mainNextButton) {
      mainNextButton.addEventListener('click', (event) => {
        event.stopPropagation();
        navigateGallery(1);
      });
    }

    if (closeButton) {
      closeButton.addEventListener('click', closeLightbox);
    }

    if (prevButton) {
      prevButton.addEventListener('click', () => navigateLightbox(-1));
    }

    if (nextButton) {
      nextButton.addEventListener('click', () => navigateLightbox(1));
    }

    if (lightboxThumbTrack) {
      lightboxThumbTrack.addEventListener('click', (event) => {
        const tempThumb = event.target.closest('[data-gallery-lightbox-temp="1"]');
        if (tempThumb) {
          syncLightboxImage(0);
          return;
        }
        const thumb = event.target.closest('[data-gallery-lightbox-thumb="1"]');
        if (thumb) {
          const index = lightboxThumbs.indexOf(thumb);
          syncLightboxImage(temporaryVariationImage ? index + 1 : index);
        }
      });
    }

    if (lightbox) {
      lightbox.addEventListener('click', (event) => {
        if (event.target === lightbox) {
          closeLightbox();
        }
      });
    }

    if (typeof mobileLightboxQuery.addEventListener === 'function') {
      mobileLightboxQuery.addEventListener('change', (event) => {
        if (event.matches) {
          closeLightbox();
        }
      });
    } else if (typeof mobileLightboxQuery.addListener === 'function') {
      mobileLightboxQuery.addListener((event) => {
        if (event.matches) {
          closeLightbox();
        }
      });
    }

    document.addEventListener('keydown', (event) => {
      if (!lightbox || lightbox.hidden) {
        return;
      }

      if (event.key === 'Escape') {
        closeLightbox();
      }

      if (event.key === 'ArrowLeft') {
        navigateLightbox(-1);
      }

      if (event.key === 'ArrowRight') {
        navigateLightbox(1);
      }
    });

    if (window.jQuery && variationForm) {
      window.jQuery(variationForm).on('found_variation', (event, variation) => {
        // Variation with its own image or gallery: rebuild the slides (variation image first, large size).
        if (variation && Array.isArray(variation.sawerna_gallery) && variation.sawerna_gallery.length) {
          setGalleryItems(variation.sawerna_gallery);
          return;
        }

        if (galleryKey !== 'product') {
          setGalleryItems(null);
        }

        const matchedIndex = findThumbIndexByVariation(variation);

        if (matchedIndex >= 0) {
          syncImage(matchedIndex);
          return;
        }

        if (variation && variation.image) {
          applyDirectGalleryImage(variation.image);
        }
      });

      window.jQuery(variationForm).on('reset_data', () => {
        if (galleryKey !== 'product') {
          setGalleryItems(null);
        }
        syncImage(defaultIndex);
      });
    }

    syncImage(activeIndex >= 0 ? activeIndex : 0);
    window.requestAnimationFrame(() => {
      syncThumbWindow(activeIndex >= 0 ? activeIndex : 0, true);
    });
  }

  const tabsRoot = document.querySelector('[data-product-tabs="1"]');
  if (tabsRoot) {
    const buttons = Array.from(tabsRoot.querySelectorAll('[data-tab-button]'));
    const panels = Array.from(tabsRoot.querySelectorAll('[data-tab-panel]'));

    const activateTab = (key) => {
      buttons.forEach((button) => {
        const isActive = button.getAttribute('data-tab-button') === key;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });

      panels.forEach((panel) => {
        const isActive = panel.getAttribute('data-tab-panel') === key;
        panel.classList.toggle('is-active', isActive);
        panel.hidden = !isActive;
      });
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => activateTab(button.getAttribute('data-tab-button')));
    });
  }

  const accordionRoot = document.querySelector('[data-product-accordion="1"]');
  if (accordionRoot) {
    const buttons = Array.from(accordionRoot.querySelectorAll('[data-accordion-button]'));
    const panels = Array.from(accordionRoot.querySelectorAll('[data-accordion-panel]'));

    const setAccordionState = (key, isOpen) => {
      const button = accordionRoot.querySelector(`[data-accordion-button="${key}"]`);
      const panel = accordionRoot.querySelector(`[data-accordion-panel="${key}"]`);

      if (!button || !panel) {
        return;
      }

      button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      panel.hidden = !isOpen;
      panel.parentElement?.classList.toggle('is-open', isOpen);
    };

    const collapseAll = () => {
      buttons.forEach((button) => {
        setAccordionState(button.getAttribute('data-accordion-button'), false);
      });
    };

    collapseAll();

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.getAttribute('data-accordion-button');
        const isOpen = button.getAttribute('aria-expanded') === 'true';
        setAccordionState(key, !isOpen);
      });
    });

    if (!panels.length) {
      collapseAll();
    }
  }

  document.querySelectorAll('.sawerna-single-product__purchase .quantity').forEach((quantity) => {
    const input = quantity.querySelector('input.qty');
    if (!input) {
      return;
    }

    let minus = quantity.querySelector('.minus');
    let plus = quantity.querySelector('.plus');

    if (!minus) {
      minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'minus';
      minus.textContent = '−';
      quantity.insertBefore(minus, input);
    }

    if (!plus) {
      plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'plus';
      plus.textContent = '+';
      quantity.appendChild(plus);
    }

    minus.addEventListener('click', () => {
      const step = parseFloat(input.step || '1') || 1;
      const min = parseFloat(input.min || '1') || 1;
      const current = parseFloat(input.value || String(min)) || min;
      input.value = String(Math.max(min, current - step));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    plus.addEventListener('click', () => {
      const step = parseFloat(input.step || '1') || 1;
      const max = parseFloat(input.max || '0') || 0;
      const min = parseFloat(input.min || '1') || 1;
      const current = parseFloat(input.value || String(min)) || min;
      const next = current + step;
      input.value = String(max > 0 ? Math.min(max, next) : next);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  document.querySelectorAll('[data-related-products="1"]').forEach((section) => {
    const track = section.querySelector('.sawerna-single-product__related-track');
    const prev = section.querySelector('[data-related-nav="prev"]');
    const next = section.querySelector('[data-related-nav="next"]');
    const mobileQuery = window.matchMedia('(max-width: 767px)');

    if (!track || !prev || !next) {
      return;
    }

    const getStep = () => {
      const card = track.querySelector('.sawerna-single-product__related-item');
      if (!card) {
        return 0;
      }

      const styles = window.getComputedStyle(track);
      const gap = parseFloat(styles.columnGap || styles.gap || '0') || 0;
      return card.getBoundingClientRect().width + gap;
    };

    const updateButtons = () => {
      const maxScroll = track.scrollWidth - track.clientWidth;
      prev.disabled = track.scrollLeft <= 4;
      next.disabled = track.scrollLeft >= maxScroll - 4;
    };

    prev.addEventListener('click', () => {
      const multiplier = mobileQuery.matches ? 1 : 4;
      track.scrollBy({ left: -(getStep() * multiplier), behavior: 'smooth' });
    });

    next.addEventListener('click', () => {
      const multiplier = mobileQuery.matches ? 1 : 4;
      track.scrollBy({ left: getStep() * multiplier, behavior: 'smooth' });
    });

    track.addEventListener('scroll', updateButtons, { passive: true });
    window.addEventListener('resize', updateButtons);
    if (typeof mobileQuery.addEventListener === 'function') {
      mobileQuery.addEventListener('change', updateButtons);
    } else if (typeof mobileQuery.addListener === 'function') {
      mobileQuery.addListener(updateButtons);
    }
    updateButtons();
  });

  document.addEventListener('keydown', (event) => {
    if (!paymentDrawer || paymentDrawer.hidden) {
      return;
    }

    if (event.key === 'Escape') {
      closePaymentDrawer();
    }
  });

  syncPaymentPlans();
})();
