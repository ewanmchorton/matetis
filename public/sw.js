self.addEventListener("install", () => {
  self.skipWaiting();
});

// Картинки с неизменным адресом сначала проверяем на сервере.
// Сохранённая копия нужна только при отсутствии связи.
const IMAGE_CACHE = "matetis-images-v1";
const IMAGE_FOLDERS = ["backgrounds", "character", "nav", "onboarding"];
const BACKGROUND_LIMIT = 64;

// Код приложения (/_next/static/): у каждого файла в адресе отпечаток содержимого, новая версия – новый адрес.
// Поэтому файл берём с телефона без проверки: повторный запуск не качает код заново.
// Старые версии вытесняются: храним не больше SCRIPT_LIMIT файлов.
const SCRIPT_CACHE = "matetis-scripts-v1";
const SCRIPT_LIMIT = 300;
const CACHES = [IMAGE_CACHE, SCRIPT_CACHE];

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("matetis-") && !CACHES.includes(name)).map((name) => caches.delete(name)),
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
  const versionedBackground = url.pathname.startsWith(`${new URL(self.registration.scope).pathname}backgrounds/`) &&
    /^[a-f0-9]{16}$/.test(url.searchParams.get("v") ?? "");
  if (versionedBackground) {
    const saved = await cache.match(event.request);
    if (saved) return saved;
  }
  let response;
  try {
    response = await fetch(event.request, { cache: "no-cache" });
  } catch (error) {
    const saved = await cache.match(event.request);
    if (!saved) throw error;
    return saved;
  }
  if (response.ok) {
    event.waitUntil(cache.put(event.request, response.clone()).then(async () => {
      if (!versionedBackground) return;
      const backgrounds = (await cache.keys()).filter(({ url: key }) => new URL(key).pathname.includes("/backgrounds/"));
      await Promise.all(backgrounds.slice(0, Math.max(0, backgrounds.length - BACKGROUND_LIMIT)).map((key) => cache.delete(key)));
    }).catch(() => {}));
  }
  return response;
}

// Обработчик нужен ещё и для того, чтобы сайт можно было поставить на экран «Домой».
// Страницы и запросы к серверу не перехватываем: иначе в разработке админка зависает на «Загружаем…»,
// потому что служебный сценарий встаёт между страницей и сервером.
self.addEventListener("fetch", (event) => {
  if (isDesignImage(event.request)) event.respondWith(freshImageOrOffline(event));
  else if (isAppScript(event.request)) event.respondWith(savedScriptOrFetch(event));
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
  return { title, body, url, icon };
}

self.addEventListener("push", (event) => {
  const message = readPush(event);
  const icon = new URL(message.icon, self.registration.scope).href;
  const target = notificationUrl(message.url);
  event.waitUntil(
    self.registration
      .showNotification(message.title, {
        body: message.body,
        icon,
        lang: "ru",
        data: { url: target },
      })
      .catch(() =>
        self.registration.showNotification(message.title || "МАТЭТИС", {
          body: message.body,
          lang: "ru",
          data: { url: target },
        }),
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
