export function accountWidget(container, help, retry) {
  let action, scriptReady, widget;
  async function show(nextAction) {
    if (action === nextAction && widget != null) return;
    action = nextAction;
    remove();
    help.textContent = '';
    retry.hidden = true;
    if (!scriptReady) {
      scriptReady = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        const failed = () => { script.remove(); reject(new Error('Turnstile unavailable')); };
        script.onload = () => { if (window.turnstile?.ready) window.turnstile.ready(resolve); else failed(); };
        script.onerror = failed;
        document.head.append(script);
      });
    }
    try {
      await scriptReady;
    } catch {
      scriptReady = null;
      if (action === nextAction) unavailable();
      return;
    }
    if (action !== nextAction || widget != null) return;
    try {
      widget = window.turnstile.render(container, {
        sitekey: container.dataset.sitekey, action, size: container.clientWidth < 300 ? 'compact' : 'flexible',
        callback: () => { help.textContent = ''; retry.hidden = true; },
        'error-callback': () => { unavailable(); return true; },
      });
    } catch { unavailable(); }
  }
  function unavailable() {
    help.textContent = 'The security check could not load.';
    retry.hidden = false;
  }
  function remove() {
    if (widget != null) window.turnstile.remove(widget);
    widget = null;
  }
  retry.onclick = () => { remove(); if (action) void show(action); };
  return {
    show,
    hide() { action = null; remove(); },
    token() { return widget == null ? '' : window.turnstile.getResponse(widget); },
    reset() { if (widget != null) window.turnstile.reset(widget); },
  };
}
