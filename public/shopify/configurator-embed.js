/*!
 * Product Configurator – host page loader.
 * Drop into a Shopify theme (assets/configurator-embed.js) or any website.
 *
 *   ProductConfigurator.mount(document.getElementById('configurator'), {
 *     src: 'https://configurator.example.com/',   // where the app is hosted
 *     productId: 'custom-canopy-tent',
 *     height: 860,                                 // min height; grows on mobile (stacked layout)
 *     onChange: (state) => {},                     // live selections + total
 *     addToCart: async (payload) => {},            // optional override; default = Shopify /cart/add.js
 *   });
 *
 * The iframe cannot call the store's /cart/add.js itself (different origin), so it posts an
 * "add-to-cart" request here and this script performs it with the customer's session.
 */
(function () {
  var SOURCE = 'product-configurator';

  function shopifyAddToCart(payload) {
    var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    return fetch(root + 'cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: payload.items }),
    }).then(function (r) {
      return r.json().then(function (body) {
        if (!r.ok) throw new Error(body.description || body.message || 'Could not add to cart');
        // let the theme refresh its cart drawer / bubble
        document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
        document.dispatchEvent(new CustomEvent('product-configurator:added', { detail: { payload: payload, response: body } }));
        return { ok: true, message: 'Added to cart', checkoutUrl: root + 'cart' };
      });
    });
  }

  function mount(container, options) {
    var opts = options || {};
    var src = new URL(opts.src || './', location.href);
    src.searchParams.set('embed', '1');
    src.searchParams.set('parentOrigin', location.origin);
    if (opts.productId) src.searchParams.set('product', opts.productId);
    if (opts.configurationId) src.searchParams.set('config', opts.configurationId);

    var minHeight = opts.height || 860;
    var iframe = document.createElement('iframe');
    iframe.src = src.toString();
    iframe.title = opts.title || 'Product configurator';
    iframe.allow = 'fullscreen; clipboard-write';
    iframe.loading = 'lazy';
    iframe.style.cssText = 'display:block;width:100%;border:0;height:' + minHeight + 'px;';
    container.appendChild(iframe);

    var appOrigin = src.origin;
    function post(type, payload, requestId) {
      iframe.contentWindow.postMessage({ source: SOURCE, type: type, payload: payload, requestId: requestId }, appOrigin);
    }

    function onMessage(e) {
      if (e.origin !== appOrigin || e.source !== iframe.contentWindow) return;
      var msg = e.data;
      if (!msg || msg.source !== SOURCE) return;
      switch (msg.type) {
        case 'ready':
          if (opts.initialConfiguration) post('load-configuration', opts.initialConfiguration);
          if (opts.initialOptions) post('set-options', opts.initialOptions);
          opts.onReady && opts.onReady(msg.payload);
          break;
        case 'resize':
          iframe.style.height = Math.max(minHeight, msg.payload.height) + 'px';
          break;
        case 'change':
          opts.onChange && opts.onChange(msg.payload);
          break;
        case 'pdf-ready':
          opts.onPdf && opts.onPdf(msg.payload);
          break;
        case 'add-to-cart':
          Promise.resolve()
            .then(function () { return (opts.addToCart || shopifyAddToCart)(msg.payload); })
            .then(function (res) { post('cart-result', Object.assign({ ok: true }, res), msg.requestId); })
            .catch(function (err) { post('cart-result', { ok: false, error: String(err && err.message || err) }, msg.requestId); });
          break;
      }
    }
    window.addEventListener('message', onMessage);

    return {
      iframe: iframe,
      setOptions: function (o) { post('set-options', o); },
      loadConfiguration: function (c) { post('load-configuration', c); },
      destroy: function () { window.removeEventListener('message', onMessage); iframe.remove(); },
    };
  }

  window.ProductConfigurator = { mount: mount };
})();
