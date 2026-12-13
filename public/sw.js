self.addEventListener("install", () => {
  self.skipWaiting();
});

// Картинки с неизменным адресом сначала проверяем на сервере.
// Сохранённая копия нужна только при отсутствии связи.
const IMAGE_CACHE = "matetis-images-v1";
const IMAGE_FOLDERS = ["backgrounds", "character", "nav", "onboarding", "merkaba"];
const BACKGROUND_LIMIT = 64;

// На сайте заранее сохраняем первые две картинки. После установки – остальные комплектные фоны.
const pendingLaunchImages = new Set();
self.addEventListener("message", (event) => {
  if (event.data?.type !== "prepare-launch-images" || !Array.isArray(event.data.paths)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(IMAGE_CACHE);
    for (const path of event.data.paths.slice(0, BACKGROUND_LIMIT)) {
      if (typeof path !== "string" || !/^(?:(?:character|merkaba|backgrounds)\/[a-zA-Z0-9_-]+)\.webp\?v=[a-f0-9]{16}$/.test(path)) continue;
      const url = new URL(path, self.registration.scope).href;
      if (await cache.match(url) || pendingLaunchImages.has(url)) continue;
      pendingLaunchImages.add(url);
      try {
        const response = await fetch(url, { priority: "low" });
        if (response.ok && response.headers.get("content-type")?.startsWith("image/")) await cache.put(url, response);
      } catch {
        // Скачивание продолжится при следующем запуске.
        break;
      } finally {
        pendingLaunchImages.delete(url);
      }
    }
    await trimLaunchImages(cache);
  })().catch(() => {}));
});

async function trimLaunchImages(cache) {
  const scope = new URL(self.registration.scope).pathname;
  const allKeys = await cache.keys();
  const keys = allKeys.filter(({ url }) => {
    const path = new URL(url).pathname;
    return path.startsWith(scope + "backgrounds/") || path === scope + "character/launch-spirit-v1.webp";
  });
  const designKeys = allKeys.filter(({ url }) =>
    ["character/", "onboarding/", "merkaba/"].some(folder => new URL(url).pathname.startsWith(scope + folder)) &&
    !new URL(url).pathname.endsWith("/launch-spirit-v1.webp"),
  );
  await Promise.all(designKeys.slice(0, Math.max(0, designKeys.length - BACKGROUND_LIMIT)).map(key => cache.delete(key)));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - BACKGROUND_LIMIT)).map((key) => cache.delete(key)));
}

// Код приложения (/_next/static/): у каждого файла в адресе отпечаток содержимого, новая версия – новый адрес.
// Поэтому файл берём с телефона без проверки: повторный запуск не качает код заново.
// Старые версии вытесняются: храним не больше SCRIPT_LIMIT файлов.
const SCRIPT_CACHE = "matetis-scripts-v1";
const SCRIPT_LIMIT = 300;
const OFFLINE_READER_CACHE = "matetis-offline-reader-v1";
const OFFLINE_BOOK_CACHE = "matetis-offline-books-v1";
const OFFLINE_SHELL = "matetis-offline-shell-v1";
const SEASON_CACHE = "matetis-season-v1";
const CACHES = [SEASON_CACHE, OFFLINE_SHELL, IMAGE_CACHE, SCRIPT_CACHE, OFFLINE_READER_CACHE, OFFLINE_BOOK_CACHE];

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("matetis-") && !name.startsWith("matetis-audio-v1-") && !CACHES.includes(name)).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// При разработке адреса кода не меняются вместе с содержимым – там храним только картинки.
const isLocal = ["localhost", "127.0.0.1"].includes(self.location.hostname);

function isAppScript(request) {
  if (isLocal || request.method !== "GET") return false;
  const url = new URL(request.url);
  return url.origin === self.location.origin && url.pathname.includes("/_next/static/");
}

async function savedScriptOrFetch(event) {
  const cache = await caches.open(SCRIPT_CACHE);
  const saved = await cache.match(event.request);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(
      cache
        .put(event.request, copy)
        .then(() => cache.keys())
        .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - SCRIPT_LIMIT)).map((key) => cache.delete(key)))),
    );
  }
  return response;
}

function isDesignImage(request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  const scopePath = new URL(self.registration.scope).pathname;
  return IMAGE_FOLDERS.some((folder) => url.pathname.startsWith(`${scopePath}${folder}/`));
}

async function freshImageOrOffline(event) {
  const cache = await caches.open(IMAGE_CACHE);
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope).pathname;
  const versionedFolders = ["backgrounds", "character", "onboarding", "merkaba"];
  const versionedImage = versionedFolders.some(folder => url.pathname.startsWith(scope + folder + "/")) &&
    /^[a-f0-9]{16}$/.test(url.searchParams.get("v") ?? "");
  if (versionedImage) {
    const saved = await cache.match(event.request);
    if (saved) return saved;
  }
  let response;
  try {
    response = await fetch(event.request, { cache: "no-cache" });
  } catch (error) {
    const saved = await cache.match(event.request) ??
      await (await caches.open(OFFLINE_READER_CACHE)).match(event.request, { ignoreSearch: versionedImage });
    if (!saved) throw error;
    return saved;
  }
  if (response.ok) {
    event.waitUntil(cache.put(event.request, response.clone()).then(async () => {
      if (!versionedImage) return;
      await trimLaunchImages(cache);
    }).catch(() => {}));
  }
  return response;
}

// Отдаём общий HTML сразу. Второй переход через redirect без сети срывается в WebKit.
async function navigationOrOfflineBooks(request, offlineUrl, route) {
  const reader = route === "offline-books";
  const shell = !reader && await (await caches.open(OFFLINE_SHELL)).match(new URL("offline", self.registration.scope));
  if (shell && (route === "offline" || self.navigator.onLine === false)) return shell;
  const controller = new AbortController();
  // Wi-Fi может оставаться включённым без интернета. Ограничиваем только ожидание заголовков.
  const timer = shell && setTimeout(() => controller.abort(), 1200);
  try {
    return await fetch(request, { signal: controller.signal });
  } catch (error) {
    if (shell) return shell;
    const saved = await (await caches.open(OFFLINE_READER_CACHE)).match(offlineUrl);
    if (!saved) throw error;
    return reader ? saved : Response.redirect(offlineUrl);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readerAssetOrFetch(event) {
  const saved = await (await caches.open(OFFLINE_SHELL)).match(event.request) ??
    await (await caches.open(OFFLINE_READER_CACHE)).match(event.request);
  if (saved) return saved;
  return isAppScript(event.request) ? savedScriptOrFetch(event) : fetch(event.request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const route = url.pathname.slice(scope.pathname.length).replace(/\/$/, "");
  const offlineUrl = new URL("offline-books/", scope);
  if (request.mode === "navigate" && (["", "program", "library", "library/element", "offline-books", "offline", "profile", "profile/journal", "navigator", "together"].includes(route) || /^practice\/[\w-]+$/.test(route))) {
    event.respondWith(navigationOrOfflineBooks(request, offlineUrl, route));
  } else if (request.destination === "image" && (route.startsWith("api/element-image/") || route.startsWith("api/screen-backgrounds/"))) {
    // Только точный адрес из недельного набора, с учётом версии.
    event.respondWith(caches.match(request, { cacheName: SEASON_CACHE }).catch(() => undefined)
      .then(saved => saved ?? fetch(request)));
  } else if (isDesignImage(request)) {
    event.respondWith(freshImageOrOffline(event));
  } else if (route.startsWith("_next/static/") || route.startsWith("vendor/")) {
    event.respondWith(readerAssetOrFetch(event));
  }
});

// Уведомления главного приложения и админки. Какое приложение их покажет, решает подписка устройства.
// iPhone с новым форматом показывает уведомление сам. Здесь – запасной путь для остальных браузеров
// и для телефона, который всё же отдал сообщение сценарию.
function readPush(event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const note = data.notification && typeof data.notification === "object" ? data.notification : {};
  const title = note.title || data.title || "МАТЭТИС";
  const body = note.body || data.body || "";
  const url = note.navigate || data.url || "/";
  const icon = note.icon || data.icon || new URL("icon-192.png", self.registration.scope).href;
  return { title, body, url, icon, receiptId: data.receiptId };
}

// Проверяем только своё уведомление. Браузер может не поддерживать чтение списка.
async function isNotificationListed(receiptId) {
  try {
    const active = await self.registration.getNotifications();
    return active.some((item) => item.data?.receiptId === receiptId);
  } catch {
    return undefined;
  }
}

// Отчёт идёт параллельно с показом. Ошибка сети не мешает уведомлению.
async function reportPush(receiptId, stage) {
  if (!receiptId) return;
  try {
    const listed = stage === "display-accepted" ? await isNotificationListed(receiptId) : undefined;
    await fetch(new URL("api/push/receipt", self.registration.scope), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receiptId, stage, listed }),
    });
  } catch {
    // Без сети сервер не получит отметку.
  }
}

self.addEventListener("push", (event) => {
  const message = readPush(event);
  const icon = new URL(message.icon, self.registration.scope).href;
  const target = notificationUrl(message.url);
  const data = { url: target, receiptId: message.receiptId };
  event.waitUntil(reportPush(message.receiptId, "received"));
  event.waitUntil(
    self.registration
      .showNotification(message.title, {
        body: message.body,
        icon,
        lang: "ru",
        data,
      })
      .catch(() =>
        self.registration.showNotification(message.title || "МАТЭТИС", {
          body: message.body,
          lang: "ru",
          data,
        }),
      )
      .then(
        () => reportPush(message.receiptId, "display-accepted"),
        async (error) => {
          await reportPush(message.receiptId, "display-failed");
          throw error;
        },
      ),
  );
});

// Путь из уведомления (/admin/...) открываем внутри приложения.
// Область служебного сценария совпадает с префиксом: на сервере /app, на GitHub Pages /matetis.
function notificationUrl(path) {
  if (typeof path === "string" && path.startsWith("http")) return path;
  const scopePath = new URL(self.registration.scope).pathname.replace(/\/$/, "");
  const inside = typeof path === "string" && path.startsWith("/") ? path : "/";
  const pathname = inside.split(/[?#]/, 1)[0];
  const inScope = pathname === scopePath || pathname.startsWith(`${scopePath}/`);
  return new URL(inScope ? inside : `${scopePath}${inside}`, self.location.origin).href;
}

// Нажатие на уведомление: открыть нужный раздел в уже открытом окне приложения или в новом.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.startsWith(self.location.origin));
      if (open) return open.navigate(url).then((client) => (client || open).focus());
      return self.clients.openWindow(url);
    }),
  );
});
