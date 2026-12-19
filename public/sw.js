// Service worker ZapisAuto: показує push-сповіщення і відкриває потрібну сторінку при натисканні.
// Кешування сторінок тут навмисно немає — лише сповіщення і сторінка «немає інтернету».

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Немає інтернету: замість помилки браузера — коротка сторінка з кнопкою «Спробувати ще раз».
// (Цей обробник також потрібен старим версіям Chrome, щоб дозволити встановити застосунок.)
const OFFLINE_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZapisAuto</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#16191C;color:#EEF0F2;
font-family:system-ui,sans-serif;text-align:center;padding:24px"><div><div style="font-size:44px">📡</div>
<p style="font-size:18px;font-weight:600;margin:12px 0 4px">Brak internetu · Немає інтернету</p>
<p style="opacity:.7;margin:0 0 18px">ZapisAuto</p><button onclick="location.reload()" style="font:inherit;font-weight:700;
padding:12px 22px;border:0;border-radius:12px;background:#F2B705;color:#16191C">↻</button></div></body></html>`;

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;   // картинки, API тощо — браузер обробляє сам
  event.respondWith(fetch(event.request).catch(() =>
    new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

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