/* 공부 스튜디오 — /study-studio/ 폴더 전용 서비스 워커
 *
 * 홈 화면에 추가(PWA 설치)와 오프라인 사용을 위한 최소 구성입니다.
 *  - 화면(HTML)은 네트워크를 먼저 봅니다. 새로 배포하면 다음에 열 때 바로 새 판이 뜹니다.
 *  - 인터넷이 끊겼을 때만 캐시에 있던 마지막 화면을 엽니다.
 *  - 아이콘·매니페스트·스타일은 캐시를 먼저 봅니다.
 *  - 글꼴(Pretendard)만 다른 주소라서, 한 번 받은 뒤에는 캐시에서 씁니다.
 * 이 폴더 밖(다른 앱)은 건드리지 않습니다.
 */
const CACHE = 'study-studio-v2';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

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
          return k !== CACHE && k.indexOf('study-studio-') === 0;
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

  // 다른 주소(글꼴 CDN 등)는 한 번 받으면 캐시에서 다시 씁니다.
  if (url.origin !== self.location.origin) {
    if (url.hostname !== 'cdn.jsdelivr.net') return;
    e.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
          return res;
        }).catch(function () { return Response.error(); });
      })
    );
    return;
  }

  var isDoc = req.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.slice(-1) === '/';

  if (isDoc) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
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
