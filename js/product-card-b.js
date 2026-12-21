/**
 * Product card colour choices (new card design).
 *
 * A colour photo button updates the same card: photo, product link (with the fabric attribute, so the
 * product page opens with that fabric selected) and, when they differ per colour, price and availability.
 * It never follows the card's product link. Delegated, so cards loaded by the shop filters work too.
 * Markup: plugins/sawerna-core/includes/product-card-design.php.
 */
(function () {
  'use strict';

  function readChoice(button) {
    try {
      var data = JSON.parse(button.getAttribute('data-card-choice') || '{}');
      return data && typeof data === 'object' ? data : null;
    } catch (error) {
      return null;
    }
  }

  function selectChoice(button) {
    var card = button.closest('[data-card-b]');
    var data = readChoice(button);
    if (!card || !data) {
      return;
    }

    var image = card.querySelector('.sawerna-card__img:not(.sawerna-card__img--hover)');
    if (image && data.src) {
      if (data.srcset) {
        image.setAttribute('srcset', data.srcset);
      } else {
        image.removeAttribute('srcset');
      }
      image.setAttribute('src', data.src);
      if (data.alt) {
        image.setAttribute('alt', data.alt);
      }
    }

    // The hover photo belongs to the default colour.
    card.classList.remove('has-hover-image');

    if (data.href) {
      card.querySelectorAll('[data-card-link], .sawerna-card__choice--more').forEach(function (link) {
        link.setAttribute('href', data.href);
      });
    }

    var price = card.querySelector('[data-card-price]');
    if (price && typeof data.price === 'string') {
      price.innerHTML = data.price;
    }

    var availability = card.querySelector('[data-card-availability]');
    if (availability && typeof data.availability === 'string') {
      availability.innerHTML = data.availability;
    }

    card.querySelectorAll('[data-card-choice]').forEach(function (other) {
      other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
    });
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    var button = target.closest('[data-card-choice]');
    if (!button) {
      return;
    }

    event.preventDefault();
    selectChoice(button);
  });
})();
