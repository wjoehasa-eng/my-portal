/* 덩어리 기차 — /jump-train/ 폴더 전용 서비스 워커
 *
 * 홈 화면에 추가(PWA 설치)에 필요한 최소 구성입니다.
 *  - 화면(HTML)은 네트워크를 먼저 봅니다. 새로 배포하면 다음에 열 때 바로 새 판이 뜹니다.
 *  - 인터넷이 끊겼을 때만 캐시에 있던 마지막 화면을 엽니다.
 *  - 아이콘·매니페스트 같은 고정 파일은 캐시를 먼저 봅니다.
 * 이 폴더 밖(/my-portal/의 다른 앱)은 건드리지 않습니다.
 */
const CACHE = 'jump-train-v4';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .catch(function () { /* 하나가 실패해도 설치는 계속 */ })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) {
          return k !== CACHE && k.indexOf('jump-train-') === 0;
        }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  // 이 폴더(/jump-train/) 밖은 손대지 않는다
  if (url.pathname.indexOf('/jump-train/') === -1) return;

  var isDoc = req.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.slice(-1) === '/';

  if (isDoc) {
    e.respondWith(
      fetch(req)
        .then(function (res) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
          return res;
        })
        .catch(function () {
          return caches.match(req)
            .then(function (hit) { return hit || caches.match('./index.html'); })
            .then(function (hit) { return hit || new Response('오프라인입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); });
        })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        return res;
      });
    })
  );
});
