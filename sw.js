'use strict';

const CACHE_NAME = 'haddadin-archive-v3';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './names/names.js',
  './js/script.js',
  './manifest.json',
  './img/icon.svg',
  './img/icon-192.png',
  './img/icon-512.png',
  './img/icon-maskable-192.png',
  './img/icon-maskable-512.png',
  './img/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const reqUrl = new URL(event.request.url);
  if (reqUrl.protocol !== 'http:' && reqUrl.protocol !== 'https:') return;

  // الطلبات الخارجية (مثل خطوط Google): الشبكة أولاً مع احتياطي الكاش
  if (reqUrl.origin !== self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            return caches.open(CACHE_NAME)
              .then((cache) => cache.put(event.request, clone))
              .catch(() => {})
              .then(() => resp);
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // الملفات المحلية: Stale-While-Revalidate مع تحديث تلقائي في الخلفية
  const cachedPromise = caches.open(CACHE_NAME).then((cache) => cache.match(event.request));
  const updatePromise = fetch(event.request.url, {
    cache: 'no-cache',
    credentials: 'same-origin'
  })
    .then((resp) => {
      if (resp && resp.status === 200 && resp.type === 'basic' && !resp.redirected) {
        const clone = resp.clone();
        return caches.open(CACHE_NAME)
          .then((cache) => cache.put(event.request, clone))
          .catch(() => {})
          .then(() => resp);
      }
      return resp;
    })
    .catch(() => null);

  event.waitUntil(updatePromise);

  event.respondWith(
    cachedPromise.then((cached) => {
      if (cached) return cached;
      return updatePromise.then((networkResp) => {
        if (networkResp) return networkResp;
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html').then((fallback) => fallback || Response.error());
        }
        return Response.error();
      });
    })
  );
});