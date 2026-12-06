if (window.isSecureContext && 'serviceWorker' in navigator) {
  const worker = new URL('../sw.js', import.meta.url);
  navigator.serviceWorker.register(worker, { type: 'module', updateViaCache: 'none' }).catch(error => {
    console.warn('Service worker indisponível.', error);
  });
}
