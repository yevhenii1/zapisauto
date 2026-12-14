// Service worker ZapisAuto: показує push-сповіщення і відкриває потрібну сторінку при натисканні.
// Кешування сторінок тут навмисно немає — лише сповіщення.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Прийшло сповіщення з сервера: { title, body, url, tag }
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'ZapisAuto', body: event.data && event.data.text() }; }
  const title = data.title || 'ZapisAuto';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: data.icon || '/icons/admin-192.png',
      badge: '/icons/admin-192.png',
      tag: data.tag,          // нове сповіщення з тим самим tag замінює старе (одна розмова — одне сповіщення)
      renotify: !!data.tag,
      data: { url: data.url || '/admin' },
    }),
  );
});

// Натиснули на сповіщення: якщо вкладка вже відкрита — переходимо в неї, інакше відкриваємо нову
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data && event.notification.data.url || '/admin', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.location.origin) && 'focus' in c) {
        await c.focus();
        if ('navigate' in c) return c.navigate(url);
        return;
      }
    }
    return self.clients.openWindow(url);
  })());
});
