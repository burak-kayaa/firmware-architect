// Service worker registration. Only for the normal production build served over http(s):
// the single-file build and file:// pages run without one, and development never caches.

/** `onUpdate` runs when a newer version has been installed while this page was open. */
export function registerServiceWorker(onUpdate: () => void): void {
  if (import.meta.env.DEV || import.meta.env.MODE === 'single') return;
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  const go = () => {
    const hadController = navigator.serviceWorker.controller !== null;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) onUpdate(); });
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline play simply is not available */ });
  };
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
