import { appPath } from "@/shared/config/app-path";
import type { Metadata } from "next";

import { APP_NAME } from "@/shared/config/brand";

export const metadata: Metadata = {
  title: `${APP_NAME} – админка`,
  // Свой значок на главном экране: открывает сразу админку, а не часть для учеников.
  // Установить его можно только со страниц админки. Картинка – design/icons/logo admin.png.
  manifest: appPath("/admin-manifest.webmanifest"),
  appleWebApp: { capable: true, title: "МАТЭТИС Админ" },
  icons: {
    icon: [{ url: appPath("/admin-icon-192.png"), type: "image/png", sizes: "192x192" }],
    apple: { url: appPath("/admin-apple-touch-icon.png"), sizes: "180x180" },
  },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
