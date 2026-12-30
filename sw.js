'use strict';

// Privacy-first: CacheStorage contains only the public, static offline message.
// No application pages, requests, responses, account data, or form data are cached.
const CACHE_PREFIX = 'jshome-pass-pwa-offline-';
const CACHE_NAME = CACHE_PREFIX + 'v1';
const OFFLINE_URL = '/pwa/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const response = await fetch(OFFLINE_URL, {cache: 'no-store'});
    if (!response.ok) throw new Error('Offline page unavailable');
    const cache = await caches.open(CACHE_NAME);
    await cache.put(OFFLINE_URL, response);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  // POST/PUT/DELETE, API calls, images, scripts and external resources:
  // no intervention, retries, replay or custom caching.
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      // Network-first navigation; do not put actual pages in CacheStorage.
      return await fetch(request, {cache: 'no-store'});
    } catch {
      const cache = await caches.open(CACHE_NAME);
      const offline = await cache.match(OFFLINE_URL);
      return offline || new Response('인터넷 연결을 확인한 후 다시 접속해 주세요.', {
        status: 503,
        headers: {'Content-Type': 'text/plain; charset=utf-8'}
      });
    }
  })());
});
