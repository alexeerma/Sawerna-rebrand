(() => {
  const form = document.querySelector('form[data-sawerna-newsletter]');
  if (!form || !window.fetch || !window.FormData) {
    return;
  }

  const config = window.sawernaNewsletter || {};
  const messages = config.messages || {};
  const ajaxUrl = config.ajaxUrl || form.getAttribute('action');
  const fallbackError = messages.error || 'Midagi läks valesti. Palun proovi uuesti.';
  const email = form.querySelector('input[type="email"]');
  const button = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[role="status"]');
  let sending = false;

  const setStatus = (text, type) => {
    if (!status) {
      return;
    }
    status.classList.remove('is-success', 'is-error');
    if (type) {
      status.classList.add(`is-${type}`);
    }
    // textContent only: server text is never parsed as HTML.
    status.textContent = text || '';
  };

  const setBusy = (busy) => {
    sending = busy;
    form.setAttribute('aria-busy', busy ? 'true' : 'false');
    if (button) {
      button.disabled = busy;
    }
  };

  // Cloudflare Turnstile (optional). The API script is loaded on first interaction with the form, not on page load.
  const turnstileConfig = config.turnstile && config.turnstile.siteKey ? config.turnstile : null;
  const turnstileBox = form.querySelector('[data-sawerna-turnstile]');
  const TOKEN_WAIT_MS = 8000;
  let turnstileReady = null; // Promise<api|null>, set on first interaction.
  let widgetId = null;
  let token = '';
  let waiters = [];

  const flushWaiters = () => {
    const pending = waiters;
    waiters = [];
    pending.forEach((resolve) => resolve(token));
  };

  const loadTurnstileApi = () =>
    new Promise((resolve) => {
      if (window.turnstile) {
        resolve(window.turnstile);
        return;
      }
      const script = document.createElement('script');
      script.src = turnstileConfig.scriptUrl;
      script.async = true;
      script.onload = () => resolve(window.turnstile || null);
      script.onerror = () => resolve(null); // Blocked or offline: submit anyway, the server applies its failure mode.
      document.head.appendChild(script);
    });

  const initTurnstile = () => {
    if (!turnstileConfig || !turnstileBox || turnstileReady) {
      return;
    }
    turnstileReady = loadTurnstileApi()
      .then((api) => {
        if (!api) {
          return null;
        }
        widgetId = api.render(turnstileBox, {
          sitekey: turnstileConfig.siteKey,
          action: turnstileConfig.action || undefined,
          appearance: 'interaction-only',
          language: 'auto',
          callback: (value) => {
            token = value || '';
            flushWaiters();
          },
          'expired-callback': () => {
            token = '';
          },
          'error-callback': () => {
            token = '';
            flushWaiters(); // Do not keep the visitor waiting; the server decides.
          },
          'before-interactive-callback': () => turnstileBox.classList.add('is-interactive'),
          'after-interactive-callback': () => turnstileBox.classList.remove('is-interactive'),
        });
        return api;
      })
      .catch(() => null)
      .then((api) => {
        if (!api) {
          flushWaiters();
        }
        return api;
      });
  };

  if (turnstileConfig && turnstileBox) {
    const onFirstInteraction = () => {
      ['focusin', 'input', 'pointerdown'].forEach((type) => form.removeEventListener(type, onFirstInteraction));
      initTurnstile();
    };
    ['focusin', 'input', 'pointerdown'].forEach((type) => form.addEventListener(type, onFirstInteraction));
  }

  // Resolves with the token, or '' when none arrives in time / the widget failed.
  const getToken = () => {
    if (!turnstileConfig || !turnstileBox) {
      return Promise.resolve('');
    }
    initTurnstile();
    if (token) {
      return Promise.resolve(token);
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (!done) {
          done = true;
          resolve(value || '');
        }
      };
      waiters.push(finish);
      window.setTimeout(() => finish(token), TOKEN_WAIT_MS);
      turnstileReady.then((api) => {
        if (!api) {
          finish('');
        }
      });
    });
  };

  // Tokens are single use: fetch a fresh one after every server response.
  const resetTurnstile = () => {
    token = '';
    if (window.turnstile && widgetId !== null) {
      try {
        window.turnstile.reset(widgetId);
      } catch (err) {
        // Widget gone; the next submit waits for a token and then submits without one.
      }
    }
  };

  if (email) {
    // Native validation blocks submit before our handler runs; mirror its state for assistive tech.
    email.addEventListener('invalid', () => email.setAttribute('aria-invalid', 'true'));
    email.addEventListener('input', () => email.removeAttribute('aria-invalid'));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) {
      return;
    }

    if (!form.checkValidity()) {
      if (email) {
        email.setAttribute('aria-invalid', email.validity.valid ? 'false' : 'true');
      }
      form.reportValidity();
      return;
    }
    if (email) {
      email.removeAttribute('aria-invalid');
    }

    setStatus('', null);
    setBusy(true);

    const body = new FormData(form);
    if (turnstileConfig && turnstileBox) {
      body.set('cf-turnstile-response', await getToken());
    }

    let response;
    try {
      response = await fetch(ajaxUrl, {
        method: 'POST',
        body,
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      resetTurnstile();
      setBusy(false);
      setStatus(messages.network || fallbackError, 'error');
      return;
    }

    resetTurnstile();

    let payload = null;
    try {
      payload = await response.json();
    } catch (err) {
      payload = null;
    }

    const serverMessage =
      payload && payload.data && typeof payload.data.message === 'string' ? payload.data.message : '';

    setBusy(false);

    if (response.ok && payload && payload.success) {
      form.reset();
      setStatus(serverMessage || fallbackError, 'success');
      return;
    }

    if (response.status === 503) {
      setStatus(serverMessage || messages.unavailable || fallbackError, 'error');
      return;
    }

    if (response.status === 429) {
      setStatus(serverMessage || messages.rateLimited || fallbackError, 'error');
      return;
    }

    // 403 usually means an expired nonce on a cached page; the server message asks for a reload.
    setStatus(serverMessage || fallbackError, 'error');
  });
})();
