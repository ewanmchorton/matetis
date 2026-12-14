import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import sharp from "sharp";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const localPreview = isGithubPages && process.env.NODE_ENV === "development";
// Сборка для сервера (Dockerfile): только нужные для запуска файлы, без pnpm install на сервере.
const isStandalone = process.env.NEXT_OUTPUT === "standalone";
// На сервере Caddy направляет с корня домена в /app. На компьютере адрес без префикса,
// прототип на GitHub Pages остаётся на /matetis.
const basePath = isGithubPages && !localPreview ? "/matetis" : isStandalone ? "/app" : "";
const backgroundsDirectory = join(process.cwd(), "public/backgrounds");
const backgroundVersions = isStandalone ? Object.fromEntries(
  readdirSync(backgroundsDirectory).filter((file) => file.endsWith(".webp")).map((file) => [
    file,
    createHash("sha256").update(readFileSync(join(backgroundsDirectory, file))).digest("hex").slice(0, 16),
  ]),
) : {};

const designFolders = ["character", "merkaba", "onboarding"];
const designVersions: Record<string, string> = Object.fromEntries(
  (isStandalone || isGithubPages ? designFolders : []).flatMap(folder =>
    readdirSync(join(process.cwd(), "public", folder)).filter(file => /\.(webp|png)$/.test(file)).map(file => [
      `/${folder}/${file}`, createHash("sha256").update(readFileSync(join(process.cwd(), "public", folder, file))).digest("hex").slice(0, 16),
    ]),
  ),
);

const launchSpiritVersion = isStandalone ? designVersions["/character/launch-spirit-v1.webp"] : "";

const nextConfig: NextConfig = {
  // Открыть локальный сервер с телефона в той же Wi-Fi-сети.
  allowedDevOrigins: ["127.0.0.1", "*.local", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: false,
  ...(localPreview && !basePath && {
    // В прототипе нет серверных таймеров, базы и отправки уведомлений.
    webpack(config) {
      config.resolve.alias[join(process.cwd(), "src/instrumentation.ts")] = false;
      return config;
    },
    async redirects() {
      return [{ source: "/matetis/:path*", destination: "/:path*", permanent: false }];
    },
  }),
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_DESIGN_VERSIONS: JSON.stringify(designVersions),
    NEXT_PUBLIC_LAUNCH_SPIRIT_VERSION: launchSpiritVersion,
    NEXT_PUBLIC_BACKGROUND_VERSIONS: JSON.stringify(backgroundVersions),
    // На GitHub Pages нет сервера: проверки входа там пропускаются (см. src/shared/auth/session.ts).
    NEXT_PUBLIC_STATIC_PROTOTYPE: isGithubPages ? "true" : "",
    NEXT_PUBLIC_SERVER_BUILD: isStandalone ? "true" : "",
  },
  ...(basePath ? { basePath } : {}),
  ...(isGithubPages && !localPreview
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
        // Адрес картинки может остаться прежним после замены: браузер сверяет её с сервером.
        async headers() {
          const images = { ...designVersions, ...Object.fromEntries(
            Object.entries(backgroundVersions).map(([file, version]) => [`/backgrounds/${file}`, version]),
          ) };
          return Object.entries(images).map(([source, version]) => ({
            source,
            has: [{ type: "query" as const, key: "v", value: version }],
            headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }],
          }));
        },
      }
    : {}),
};

export default async function config(): Promise<NextConfig> {
  const icons = await Promise.all(["program", "together", "library", "profile"].map(async (name) => {
    const file = await sharp(join(process.cwd(), "public/nav", `${name}.png`)).resize(96).png().toBuffer();
    return [name, `data:image/png;base64,${file.toString("base64")}`] as const;
  }));
  return {
    ...nextConfig,
    env: { ...nextConfig.env, NEXT_PUBLIC_NAV_ICONS: JSON.stringify(Object.fromEntries(icons)) },
  };
}
