import { APP_NAME } from "@/shared/config/brand";

export const dynamic = "force-static";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Адреса без слэша на конце: сервер перенаправляет /app/ на /app, и при scope "/app/"
 * Android открывал приложение как внешнюю страницу – с полосой адреса и всегда с начала.
 * id прежний (/app/), чтобы уже установленный значок обновился, а не считался другим приложением.
 */
export function GET() {
  return Response.json(
    {
      id: `${basePath}/`,
      name: APP_NAME,
      short_name: APP_NAME,
      description: "Практики по типу и текущей стихии.",
      start_url: basePath || "/",
      scope: basePath || "/",
      display: "standalone",
      background_color: "#f7f4ee",
      theme_color: "#f7f4ee",
      lang: "ru",
      icons: [
        { src: `${basePath}/icon-192.png`, sizes: "192x192", type: "image/png" },
        { src: `${basePath}/icon-512.png`, sizes: "512x512", type: "image/png" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
