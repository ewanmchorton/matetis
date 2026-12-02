import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
// Сборка для сервера (Dockerfile): только нужные для запуска файлы, без pnpm install на сервере.
const isStandalone = process.env.NEXT_OUTPUT === "standalone";
// На сервере приложение открывается по адресу /app. Корень домена позже займёт страница о МАТЭТИС,
// а пока Caddy перенаправляет туда с корня (deploy/Caddyfile). На компьютере адрес без префикса,
// прототип на GitHub Pages остаётся на /matetis.
const basePath = isGithubPages ? "/matetis" : isStandalone ? "/app" : "";

const nextConfig: NextConfig = {
  // Открыть локальный сервер с телефона в той же Wi-Fi-сети.
  allowedDevOrigins: ["127.0.0.1", "*.local", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: false,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    // На GitHub Pages нет сервера: проверки входа там пропускаются (см. src/shared/auth/session.ts).
    NEXT_PUBLIC_STATIC_PROTOTYPE: isGithubPages ? "true" : "",
    NEXT_PUBLIC_SERVER_BUILD: isStandalone ? "true" : "",
  },
  ...(basePath ? { basePath } : {}),
  ...(isGithubPages
    ? {
        output: "export",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
  ...(isStandalone
    ? {
        output: "standalone",
        // Не убирать слэш у /app/. Иначе Android считает запуск чужой страницей
        // и каждый раз открывает начало, вместо уже открытых практик.
        skipTrailingSlashRedirect: true,
        // Картинки оформления браузер хранит сутки без вопросов к серверу, ещё неделю показывает
        // сохранённую и тихо обновляет. Имена файлов постоянные, поэтому дольше нельзя:
        // новый фон под тем же именем дошёл бы до людей слишком поздно.
        async headers() {
          return ["backgrounds", "character", "nav", "onboarding"].map((folder) => ({
            source: `/${folder}/:file*`,
            headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
          }));
        },
      }
    : {}),
};

export default nextConfig;
