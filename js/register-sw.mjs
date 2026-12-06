if (window.isSecureContext && 'serviceWorker' in navigator) {
  const worker = new URL('../sw.js', import.meta.url);
  const workers = navigator.serviceWorker;
  const initialController = workers.controller;

  workers.register(worker, { type: 'module', updateViaCache: 'none' }).then(registration => {
    let notice;
    let reloadRequested = false;
    const controllerChanged = () => Boolean(initialController && workers.controller !== initialController);

    function offerUpdate() {
      if (notice || (!controllerChanged() && !(registration.waiting && workers.controller))) return;
      notice = document.createElement('aside');
      notice.className = 'pwa-update';
      const message = document.createElement('span');
      message.setAttribute('role', 'status');
      message.textContent = 'Nova versão disponível.';
      const update = document.createElement('button');
      update.type = 'button';
      update.textContent = 'Atualizar app';
      update.onclick = () => {
        if (controllerChanged()) {
          location.reload();
        } else if (registration.waiting) {
          reloadRequested = true;
          registration.waiting.postMessage('ACTIVATE_UPDATE');
        }
      };
      notice.append(message, update);
      document.querySelector('.app-bar').after(notice);
    }

    function watchInstallation() {
      registration.installing?.addEventListener('statechange', offerUpdate);
    }

    workers.addEventListener('controllerchange', () => {
      if (!controllerChanged()) return;
      if (reloadRequested) location.reload();
      else offerUpdate();
    });
    registration.addEventListener('updatefound', watchInstallation);
    watchInstallation();
    offerUpdate();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        registration.update().then(offerUpdate).catch(() => {});
      }
    });
  }).catch(error => {
    console.warn('Service worker indisponível.', error);
  });
}
