import { PageError } from "@/shared/ui/page-error";

// Caddy запрашивает этот готовый HTML, если сервер не смог отрисовать страницу.
export default function ServerErrorPage() {
  return <PageError />;
}
