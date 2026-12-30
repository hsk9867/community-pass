'use strict';
(() => {
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone === true;
  let pendingInstall = null;
  let mount = null;
  let action = null;
  let help = null;
  let status = null;

  function syncUI() {
    if (!mount) return;
    mount.hidden = isStandalone();
    action.textContent = pendingInstall ? '앱 설치하기' : '홈 화면에 추가하는 방법';
    if (isStandalone()) pendingInstall = null;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    // Only suppress the browser's native UI if there is our replacement UI.
    if (!document.querySelector('[data-pass-pwa-install]')) return;
    event.preventDefault();
    pendingInstall = event;
    syncUI();
  });

  window.addEventListener('appinstalled', () => {
    pendingInstall = null;
    if (status) status.textContent = '앱 설치가 완료되었습니다.';
    syncUI();
  });

  function init() {
    mount = document.querySelector('[data-pass-pwa-install]');
    if (!mount) return;
    action = mount.querySelector('[data-pwa-action]');
    help = mount.querySelector('[data-pwa-help]');
    status = mount.querySelector('[data-pwa-status]');
    if (!action || !help || !status) return;
    action.addEventListener('click', async () => {
      if (!pendingInstall) {
        help.hidden = !help.hidden;
        action.setAttribute('aria-expanded', String(!help.hidden));
        return;
      }
      const prompt = pendingInstall;
      pendingInstall = null;
      try {
        await prompt.prompt();
        const result = await prompt.userChoice;
        status.textContent = result.outcome === 'accepted'
          ? '설치 요청을 승인했습니다. 홈 화면을 확인해 주세요.'
          : '원할 때 브라우저 메뉴를 이용해 다시 설치할 수 있습니다.';
      } catch {
        status.textContent = '브라우저 메뉴의 앱 설치 또는 홈 화면 추가를 이용해 주세요.';
        help.hidden = false;
        action.setAttribute('aria-expanded', 'true');
      }
      syncUI();
    });
    syncUI();
    mount.hidden = isStandalone();
    const media = window.matchMedia('(display-mode: standalone)');
    if (media.addEventListener) media.addEventListener('change', syncUI);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once: true});
  } else {
    init();
  }

  async function registerWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    try {
      const url = new URL('/sw.js', location.origin).href;
      const existing = await navigator.serviceWorker.getRegistration('/');
      const previous = existing && (existing.active || existing.waiting || existing.installing);
      // Do not replace an unrelated service worker automatically.
      if (previous && previous.scriptURL !== url) {
        console.warn('[PASS PWA] Existing service worker detected; integration required.');
        return;
      }
      await navigator.serviceWorker.register('/sw.js', {
        scope: '/', updateViaCache: 'none'
      });
    } catch (error) {
      // Registration failure must never prevent existing website functions.
      console.warn('[PASS PWA] Service worker registration failed:', error);
    }
  }
  if (document.readyState === 'complete') registerWorker();
  else window.addEventListener('load', registerWorker, {once: true});
})();
