/**
 * WatchAR for a shop page. Put the script anywhere and mark the buttons:
 *
 *   <script src="https://YOUR-WATCHAR/embed.js" async></script>
 *   <button data-watchar="diver" data-watchar-buy="Add to bag">Try it on</button>
 *
 * or open it yourself: WatchAR.open({ product: 'diver', buy: 'Add to bag', onEvent: (e) => … }).
 * Every event is also sent to the page as a `watchar` CustomEvent on `window`, for analytics:
 * ready, product, try-on, on-wrist, photo, buy, close.
 */
(() => {
  const base = new URL('.', document.currentScript.src);
  let current = null;

  function close() {
    if (!current) return;
    current.frame.remove();
    document.documentElement.style.overflow = current.overflow;
    current.focus?.focus();
    current = null;
  }

  function open({ product, buy, camera = false, onEvent } = {}) {
    close();
    const url = new URL(base);
    url.searchParams.set('embed', buy ?? '');
    if (product) url.searchParams.set('product', product);
    if (camera) url.searchParams.set('mode', 'ar');
    const frame = document.createElement('iframe');
    frame.src = url.href;
    frame.title = 'Virtual try-on';
    frame.allow = 'camera; web-share; fullscreen';
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647;background:#000';
    current = { frame, onEvent, overflow: document.documentElement.style.overflow, focus: document.activeElement };
    document.documentElement.style.overflow = 'hidden';
    document.body.append(frame);
    frame.focus();
  }

  const select = (product) =>
    current?.frame.contentWindow.postMessage({ source: 'watchar', type: 'select', product }, base.origin);

  window.addEventListener('message', ({ source, origin, data }) => {
    if (!current || source !== current.frame.contentWindow || origin !== base.origin || data?.source !== 'watchar') return;
    const { onEvent } = current;
    if (data.type === 'close' || data.type === 'buy') close();
    onEvent?.(data);
    window.dispatchEvent(new CustomEvent('watchar', { detail: data }));
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-watchar]');
    if (!button) return;
    event.preventDefault();
    open({ product: button.dataset.watchar, buy: button.dataset.watcharBuy, camera: 'watcharCamera' in button.dataset });
  });

  window.WatchAR = { open, close, select };
})();
