/**
 * "Lehe valikud → Avaleht": move slides, category tiles and new design sections up/down.
 * The posted order follows the DOM order. Adding/removing rows and image pickers: js/admin-homepage.js.
 */
(function ($) {
  'use strict';

  const move = (item, direction) => {
    if (!item.length) {
      return;
    }

    if (direction < 0) {
      const prev = item.prev();
      if (prev.length) {
        item.insertBefore(prev);
      }
    } else {
      const next = item.next();
      if (next.length) {
        item.insertAfter(next);
      }
    }
  };

  $(document).on('click', '[data-home-item-up="1"], [data-home-item-down="1"]', function (event) {
    event.preventDefault();
    const button = $(this);
    move(button.closest('[data-home-slide-item="1"]'), button.is('[data-home-item-up="1"]') ? -1 : 1);
    button.trigger('focus');
  });

  $(document).on('click', '[data-hd-section-up="1"], [data-hd-section-down="1"]', function (event) {
    event.preventDefault();
    const button = $(this);
    move(button.closest('[data-hd-section]'), button.is('[data-hd-section-up="1"]') ? -1 : 1);
    button.trigger('focus');
  });

  /*
   * Show only the settings that have an effect: data-hd-new while "Uus avalehe kujundus" is checked, data-hd-old
   * otherwise. Same grammar as sawerna_home_design_admin_condition(): space = any of, "+" = all of; tokens 1, 0,
   * new:<section>, old:<section>, picks-empty, tiles-empty. Hidden blocks stay in the form, so their values are saved.
   */
  const checked = (selector) => $(selector).is(':checked');
  const token = (name) => {
    if (name === '1') {
      return true;
    }
    if (name.indexOf('new:') === 0) {
      const key = name.slice(4);
      return checked(key === 'blog' ? '#sawerna-hd-blog' : '#sawerna-hd-visible-' + key);
    }
    if (name.indexOf('old:') === 0) {
      const box = $('#sawerna-hd-visible-old-' + name.slice(4));
      return !box.length || box.is(':checked');
    }
    if (name === 'picks-empty') {
      const value = $('#sawerna-hd-picks-products').val();
      return !value || !value.length;
    }
    if (name === 'tiles-empty') {
      return !$('#sawerna-hd-tiles-root select').filter(function () {
        return this.value && this.value !== '0';
      }).length;
    }
    return false;
  };
  const condition = (expression) => String(expression || '').trim().split(/\s+/).some((group) => group !== '' && group.split('+').every(token));

  const apply = () => {
    const toggle = $('#sawerna-hd-enabled');
    if (!toggle.length) {
      return;
    }
    const isNew = toggle.is(':checked');
    $('[data-hd-new]').each(function () {
      this.hidden = !condition(this.getAttribute(isNew ? 'data-hd-new' : 'data-hd-old'));
    });
  };

  $(document).on('change', '#sawerna-hd-enabled, [id^="sawerna-hd-visible-"], #sawerna-hd-blog, #sawerna-hd-picks-products, #sawerna-hd-tiles-root select', apply);
  $(document).on('click', '[data-home-slide-add="1"], [data-home-slide-remove="1"]', () => window.setTimeout(apply, 0));
  $(apply);
})(jQuery);
