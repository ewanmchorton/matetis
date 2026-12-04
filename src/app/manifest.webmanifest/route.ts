import { appPath } from "@/shared/config/app-path";
import { APP_NAME } from "@/shared/config/brand";

export const dynamic = "force-static";

/** Со слэшем на конце: этот адрес сервер отдаёт как есть и он внутри приложения. */
const root = appPath("/");

export function GET() {
  return Response.json(
    {
      // id прежний, чтобы уже установленный значок обновился, а не стал вторым приложением.
      id: root,
      name: APP_NAME,
      short_name: APP_NAME,
      description: "Практики по типу и текущей стихии.",
      // Сразу программа: без перехода через корень. Не вошёл или нет доступа – страница отправит куда нужно.
      start_url: `${root}program`,
      scope: root,
      // Значок возвращает уже открытый экран, а не начинает путь заново.
      launch_handler: { client_mode: "focus-existing" },
      display: "standalone",
      background_color: "#f7f4ee",
      theme_color: "#f7f4ee",
      lang: "ru",
      icons: [
        { src: appPath("/icon-192.png"), sizes: "192x192", type: "image/png" },
        { src: appPath("/icon-512.png"), sizes: "512x512", type: "image/png" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
