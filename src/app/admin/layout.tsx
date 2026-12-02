import type { Metadata } from "next";

import { APP_NAME } from "@/shared/config/brand";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: `${APP_NAME} – админка`,
  // Свой значок на главном экране: открывает сразу админку, а не часть для учеников.
  // Установить его можно только со страниц админки. Картинка – design/icons/logo admin.png.
  manifest: `${basePath}/admin-manifest.webmanifest`,
  appleWebApp: { capable: true, title: "МАТЭТИС Админ" },
  icons: {
    icon: [{ url: `${basePath}/admin-icon-192.png`, type: "image/png", sizes: "192x192" }],
    apple: { url: `${basePath}/admin-apple-touch-icon.png`, sizes: "180x180" },
  },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
