/*
 * Service worker — รับ Web Push จาก Firebase Cloud Messaging แล้วแสดงเป็นการแจ้งเตือน
 * ค่า Firebase ส่งมากับ URL ตอนลงทะเบียน (?cfg=...) จาก config.js จึงไม่ต้องแก้ไฟล์นี้
 * ข้อความแจ้งเตือนไม่มีข้อมูลผู้ป่วย (ฝั่งเซิร์ฟเวอร์ตัดออกตั้งแต่ต้นทาง)
 */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

var CFG = {};
try { CFG = JSON.parse(new URL(self.location.href).searchParams.get('cfg') || '{}'); } catch (e) { CFG = {}; }

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

if (CFG.apiKey && CFG.messagingSenderId) {
  firebase.initializeApp(CFG);
  firebase.messaging().onBackgroundMessage(function (p) {
    var d = (p && p.data) || {};
    return self.registration.showNotification(d.title || 'ระบบบริหารความเสี่ยง', {
      body: d.body || '',
      icon: 'icon-192.png',
      badge: 'badge-72.png',
      tag: d.tag || 'rm',
      renotify: true,
      requireInteraction: d.urgent === '1' && /Sentinel/i.test(d.title || ''),
      data: { link: d.link || self.registration.scope, irNo: d.irNo || '' }
    });
  });
}

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var d = e.notification.data || {};
  var url = d.link || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        c.postMessage({ rmOpenIr: d.irNo || '' });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
