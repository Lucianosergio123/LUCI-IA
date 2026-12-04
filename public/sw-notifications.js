// Service Worker companion script for online & offline Luci IA notifications

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SHOW_NOTIFICATION' && self.registration && typeof self.registration.showNotification === 'function') {
    const title = String(data.title || 'Luci IA');
    const body = String(data.body || '');
    const tag = data.tag ? String(data.tag) : undefined;
    const url = data.url ? String(data.url) : '/';
    const requireInteraction = Boolean(data.requireInteraction);

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        tag,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        renotify: Boolean(tag),
        requireInteraction,
        data: { url },
      })
    );
  }
});

self.addEventListener('push', (event) => {
  if (!self.registration || typeof self.registration.showNotification !== 'function') return;
  let payload = { title: 'Luci IA · Alerta', body: 'Tens uma nova notificação de vigilância.', tag: 'luci-push', url: '/?tab=smarthome' };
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
      tag: payload.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      requireInteraction: true,
      data: { url: payload.url || '/?tab=smarthome' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('postMessage' in client) {
            client.postMessage({ type: 'NOTIFICATION_CLICK', url: targetUrl });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
