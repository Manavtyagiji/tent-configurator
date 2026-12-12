/**
 * postMessage protocol between the configurator (inside an <iframe>) and the host page
 * (e.g. a Shopify product template). All messages: { source: 'product-configurator', type, requestId?, payload }.
 *
 * iframe -> host : ready | resize | change | add-to-cart (request) | pdf-ready
 * host -> iframe : load-configuration | set-options | cart-result (response to add-to-cart)
 */
export const MSG_SOURCE = 'product-configurator';

export type EmbedMessage = { source: typeof MSG_SOURCE; type: string; requestId?: string; payload?: unknown };

export class EmbedBridge {
  readonly embedded: boolean;
  private targetOrigin: string;
  private handlers = new Map<string, Set<(payload: unknown, msg: EmbedMessage) => void>>();
  private pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: number }>();

  /**
   * @param allowedOrigins host origins allowed to talk to us. '*' only for local development.
   */
  constructor(private allowedOrigins: string[]) {
    this.embedded = typeof window !== 'undefined' && window.parent !== window;
    const params = new URLSearchParams(location.search);
    // The host passes its origin so we never post configuration data to an unknown page.
    const hinted = params.get('parentOrigin') ?? (document.referrer ? new URL(document.referrer).origin : '');
    this.targetOrigin = this.isAllowed(hinted) ? hinted : allowedOrigins.includes('*') ? '*' : '';
    if (this.embedded) window.addEventListener('message', this.onMessage);
  }

  private isAllowed(origin: string) {
    return !!origin && (this.allowedOrigins.includes('*') || this.allowedOrigins.includes(origin));
  }

  private onMessage = (e: MessageEvent) => {
    const msg = e.data as EmbedMessage;
    if (!msg || msg.source !== MSG_SOURCE || !this.isAllowed(e.origin)) return;
    if (msg.requestId && this.pending.has(msg.requestId)) {
      const p = this.pending.get(msg.requestId)!;
      clearTimeout(p.timer);
      this.pending.delete(msg.requestId);
      const payload = msg.payload as { ok?: boolean; error?: string };
      if (payload?.ok === false) p.reject(new Error(payload.error ?? 'Host rejected request'));
      else p.resolve(msg.payload);
      return;
    }
    this.handlers.get(msg.type)?.forEach((h) => h(msg.payload, msg));
  };

  post(type: string, payload?: unknown, requestId?: string) {
    if (!this.embedded || !this.targetOrigin) return;
    window.parent.postMessage({ source: MSG_SOURCE, type, payload, requestId } satisfies EmbedMessage, this.targetOrigin);
  }

  request<T>(type: string, payload: unknown, timeoutMs = 15000): Promise<T> {
    const requestId = Math.random().toString(36).slice(2);
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('Host page did not respond'));
      }, timeoutMs);
      this.pending.set(requestId, { resolve: resolve as (v: unknown) => void, reject, timer });
      this.post(type, payload, requestId);
    });
  }

  on(type: string, handler: (payload: unknown, msg: EmbedMessage) => void) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type)!.add(handler);
    return () => void this.handlers.get(type)?.delete(handler);
  }

  /** Lets the host size the iframe to its content. */
  observeHeight(el: HTMLElement) {
    if (!this.embedded) return () => {};
    const ro = new ResizeObserver(() => this.post('resize', { height: Math.ceil(el.scrollHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }
}
