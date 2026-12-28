/**
 * Homepage hero slider (new design, template-parts/home/hero.php).
 * Buttons (slide bars, arrows), Left/Right arrow keys inside the slider and horizontal swipe change slides.
 * Autoplay only when the admin enabled it (data-hp-autoplay), never with prefers-reduced-motion; it pauses on
 * hover/focus, when the tab is hidden and with the pause button.
 */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('[data-hp-hero="1"]').forEach((root) => {
    const slides = Array.from(root.querySelectorAll('[data-hp-slide]'));
    const dots = Array.from(root.querySelectorAll('[data-hp-dot]'));
    const live = root.querySelector('[data-hp-live="1"]');
    const pauseButton = root.querySelector('[data-hp-pause="1"]');
    const track = root.querySelector('[data-hp-slides="1"]');
    const count = slides.length;
    let active = 0;

    if (count < 2) {
      return;
    }

    const delay = Number(root.getAttribute('data-hp-autoplay')) || 0;
    const autoplay = delay >= 2000 && !reduceMotion;
    let timer = null;
    let stopped = false; // Pause button.
    let held = false; // Hover or focus inside.

    const announce = (index) => {
      if (!live || (autoplay && !stopped)) {
        return;
      }
      const title = slides[index].querySelector('.sawerna-hp-hero__title');
      live.textContent = (title ? title.textContent.replace(/\s+/g, ' ').trim() + ' ' : '') + (index + 1) + ' / ' + count;
    };

    const show = (index, fromUser) => {
      active = ((index % count) + count) % count;
      root.setAttribute('data-tone', slides[active].getAttribute('data-tone') || 'dark');
      slides.forEach((slide, i) => {
        const on = i === active;
        slide.classList.toggle('is-active', on);
        slide.inert = !on;
        if (on) {
          slide.removeAttribute('aria-hidden');
          slide.removeAttribute('inert');
        } else {
          slide.setAttribute('aria-hidden', 'true');
          slide.setAttribute('inert', '');
        }
      });
      dots.forEach((dot, i) => dot.setAttribute('aria-pressed', i === active ? 'true' : 'false'));
      if (fromUser) {
        announce(active);
      }
    };

    const stopTimer = () => {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const startTimer = () => {
      stopTimer();
      if (autoplay && !stopped && !held && !document.hidden) {
        timer = window.setInterval(() => show(active + 1, false), delay);
      }
    };

    root.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button || !root.contains(button)) {
        return;
      }
      if (button.hasAttribute('data-hp-dot')) {
        show(Number(button.getAttribute('data-hp-dot')) || 0, true);
        startTimer();
      } else if (button.hasAttribute('data-hp-shift')) {
        show(active + (Number(button.getAttribute('data-hp-shift')) || 1), true);
        startTimer();
      }
    });

    root.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
        return;
      }
      event.preventDefault();
      const onDot = event.target.closest && event.target.closest('[data-hp-dot]');
      const onCta = event.target.closest && event.target.closest('.sawerna-hp-hero__cta');
      show(active + (event.key === 'ArrowRight' ? 1 : -1), true);
      if (onDot && dots[active]) {
        dots[active].focus({ preventScroll: true });
      } else if (onCta) {
        const cta = slides[active].querySelector('.sawerna-hp-hero__cta');
        if (cta) {
          cta.focus({ preventScroll: true });
        }
      }
      startTimer();
    });

    // Swipe: touch and pen only (mouse uses the buttons). touch-action: pan-y keeps vertical scrolling native.
    let origin = null;
    if (track) {
      track.addEventListener('pointerdown', (event) => {
        origin = event.pointerType !== 'mouse' && event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
      });
      track.addEventListener('pointerup', (event) => {
        if (!origin) {
          return;
        }
        const dx = origin.x - event.clientX;
        const dy = origin.y - event.clientY;
        origin = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          show(active + (dx > 0 ? 1 : -1), true);
          startTimer();
        }
      });
      track.addEventListener('pointercancel', () => {
        origin = null;
      });
    }

    if (autoplay) {
      if (pauseButton) {
        pauseButton.hidden = false;
        pauseButton.addEventListener('click', () => {
          stopped = !stopped;
          pauseButton.classList.toggle('is-paused', stopped);
          pauseButton.setAttribute('aria-label', pauseButton.getAttribute(stopped ? 'data-label-play' : 'data-label-pause') || '');
          if (live) {
            live.setAttribute('aria-live', stopped ? 'polite' : 'off');
          }
          startTimer();
        });
      }
      if (live) {
        live.setAttribute('aria-live', 'off');
      }
      root.addEventListener('mouseenter', () => {
        held = true;
        stopTimer();
      });
      root.addEventListener('mouseleave', () => {
        held = root.contains(document.activeElement);
        startTimer();
      });
      root.addEventListener('focusin', () => {
        held = true;
        stopTimer();
      });
      root.addEventListener('focusout', (event) => {
        if (!root.contains(event.relatedTarget)) {
          held = root.matches(':hover');
          startTimer();
        }
      });
      document.addEventListener('visibilitychange', startTimer);
      startTimer();
    }
  });
})();
