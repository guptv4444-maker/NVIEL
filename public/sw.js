const CACHE_NAME = 'nviel-app-v5-live';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json?v=3', '/nviel_official_logo.png?v=3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Handle incoming Web Push notifications
self.addEventListener('push', (event) => {
  let payload = {
    title: 'NVIEL Marketplace',
    body: 'You have a new real-time update.',
    requestId: '',
    notificationId: '',
    recipientRole: 'customer'
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/nviel_official_logo.png',
      badge: '/nviel_official_logo.png',
      tag: payload.requestId || payload.notificationId || 'nviel-notification',
      data: payload
    })
  );
});

// Handle user tap/click on OS / system tray notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.requestId
    ? `/?requestId=${encodeURIComponent(data.requestId)}`
    : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'NVIEL_NOTIFICATION_CLICK',
            requestId: data.requestId || null,
            notificationId: data.notificationId || null,
            recipientRole: data.recipientRole || null
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Network-First Strategy for HTML and App Code to ensure instant real-time live sync
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Never cache real-time API or SSE requests
  if (event.request.url.includes('/api/')) return;

  // For navigation requests (HTML/App Entry), ALWAYS fetch latest from network first
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(
      fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => caches.match('/index.html') || caches.match(event.request))
    );
    return;
  }

  // Stale-While-Revalidate for other static assets
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
