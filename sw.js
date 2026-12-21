// 雲端導播通話系統-WebTalk 背景程式：讓網頁可以加到主畫面，並在待機時收到呼叫推播
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) { p = { body: e.data && e.data.text() }; }
  const d = p.data || (p.notification ? Object.assign({}, p.notification, p.data) : p) || {};
  const title = d.title || '雲端導播通話系統-WebTalk 呼叫';
  const ios = /iPhone|iPad|iPod/.test(self.navigator.userAgent);
  const ringing = d.ring === '1';
  e.waitUntil(self.registration.showNotification((ringing ? '📞 ' : '') + title, {
    body: d.body || '有人在呼叫你',
    // 響鈴時每 4 秒會再推一次：Android 用同一則通知重新響；iPhone 每次是新通知才會再響一次
    tag: (d.tag || 'intercom') + (ringing && ios ? '-' + (d.seq || 0) : ''),
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: ringing ? [800, 300, 800, 300, 800, 300, 800] : [500, 200, 500],
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // 清掉同一通呼叫的其他通知
  e.waitUntil(self.registration.getNotifications().then((ns) => ns.forEach((n) => n.close())));
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const q = new URL(url, self.location.href).searchParams;
    const group = q.get('group');
    for (const c of all) {
      if ('focus' in c) {
        await c.focus();
        if (group) c.postMessage({ type: 'open', group, ring: !!q.get('ring'), from: q.get('from') || '' });
        return;
      }
    }
    return self.clients.openWindow(url);
  })());
});
