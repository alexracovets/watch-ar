/**
 * Talking to the shop page that shows this app in an iframe (see public/embed.js). What goes out is
 * only what the visitor did, never a picture: any page may frame the app and listen.
 */
export type HostEvent =
  | { type: 'ready' }
  | { type: 'product'; product: string }
  /** the camera started */
  | { type: 'try-on'; product: string }
  /** the watch is on the wrist, this long after the camera started */
  | { type: 'on-wrist'; product: string; afterMs: number }
  | { type: 'photo'; product: string }
  | { type: 'buy'; product: string }
  | { type: 'close' };

const SOURCE = 'watchar';

export const tellHost = (event: HostEvent) => {
  if (window.parent !== window) window.parent.postMessage({ source: SOURCE, ...event }, '*');
};

/** The shop page may switch the product while the app is open. @returns a function that stops listening */
export function onHostProduct(callback: (product: string) => void) {
  const listen = ({ source, data }: MessageEvent) => {
    if (source === window.parent && data?.source === SOURCE && data.type === 'select' && typeof data.product === 'string') {
      callback(data.product);
    }
  };
  window.addEventListener('message', listen);
  return () => window.removeEventListener('message', listen);
}
