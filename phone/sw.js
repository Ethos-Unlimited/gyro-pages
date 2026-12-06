// Gyro alerts, the phone's side (docs/ALERTS.md). A push from Gyro's server
// carries { k: kind, t?: title, at: ms }; the words for each kind are here,
// so the only text that ever travels is a session's title, and only when
// "Show titles" is on in Gyro, or for "went quiet" the name you gave the
// computer. Nothing is sent back: a tap opens this page.
'use strict';

// [headline with a title, headline without, second line]
var WORDS = {
  needs: ['{t} needs you', 'A session needs you', 'It has a question.'],
  done: ['{t} finished. Your turn.', 'A session finished. Your turn.', 'Review the changes.'],
  limit: ['{t} hit a usage limit', 'A session hit a usage limit', 'Continue when it resets.'],
  night: ['', 'While you slept', 'Your night report is ready.'],
  test: ['', 'Gyro alerts are on', 'This phone gets an alert when a session needs you.'],
  // From Gyro's server, not from a computer: one that a night shift counted
  // on stopped answering. {t} is the name its person typed for it.
  quiet: ['{t} went quiet', 'Your computer went quiet', 'Gyro stopped answering during a night shift.'],
};
var KEPT = 20; // alerts the page lists

// What a push says. Anything unreadable still shows one plain line: a phone
// that gets a push must show something, or it stops getting them.
function wordsFor(data) {
  var w = (data && Object.prototype.hasOwnProperty.call(WORDS, data.k) && WORDS[data.k]) || null;
  if (!w) return { title: 'Gyro', body: 'Something needs you on your computer.' };
  var t = typeof data.t === 'string' ? data.t.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return { title: t && w[0] ? w[0].replace('{t}', t) : w[1], body: w[2] };
}

// The last few alerts, for the page. One small JSON entry in this page's
// own cache: it never leaves the phone.
function keep(entry) {
  return caches.open('gyro-alerts').then(function (c) {
    return c.match('recent').then(function (r) {
      return r ? r.json() : [];
    }).catch(function () {
      return [];
    }).then(function (list) {
      list.unshift(entry);
      return c.put('recent', new Response(JSON.stringify(list.slice(0, KEPT)), { headers: { 'Content-Type': 'application/json' } }));
    });
  }).catch(function () {});
}

self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (e) {
  var data = null;
  try {
    data = e.data ? e.data.json() : null;
  } catch (err) {}
  var w = wordsFor(data);
  var at = data && typeof data.at === 'number' ? data.at : Date.now();
  e.waitUntil(Promise.all([
    self.registration.showNotification(w.title, { body: w.body, icon: 'icon-192.png', badge: 'icon-192.png', timestamp: at }),
    keep({ title: w.title, body: w.body, at: at }).then(function () {
      return self.clients.matchAll({ type: 'window' });
    }).then(function (list) {
      list.forEach(function (c) {
        c.postMessage('alert');
      });
    }),
  ]));
});

// A tap shows the page (the list of what arrived). It tells Gyro nothing.
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (list) {
    for (var i = 0; i < list.length; i++) if ('focus' in list[i]) return list[i].focus();
    return self.clients.openWindow('./');
  }));
});
