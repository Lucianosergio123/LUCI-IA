export type BrowserNotifPermission = NotificationPermission | 'unsupported';

export function getNotificationPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag?: string,
  options?: { url?: string; requireInteraction?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const targetUrl = options?.url || '/';
  const requireInteraction = Boolean(options?.requireInteraction);

  // Prefer Service Worker registration so notifications work both online & offline
  // and across desktop/Android PWAs where window.Notification constructor may throw.
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        if (reg.active) {
          reg.active.postMessage({
            type: 'SHOW_NOTIFICATION',
            title,
            body,
            tag,
            url: targetUrl,
            requireInteraction,
          });
          return true;
        }
        if (typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            tag,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            requireInteraction,
            data: { url: targetUrl },
          });
          return true;
        }
      }
    }
  } catch {}

  try {
    new Notification(title, {
      body,
      tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      requireInteraction,
    });
    return true;
  } catch {
    return false;
  }
}
