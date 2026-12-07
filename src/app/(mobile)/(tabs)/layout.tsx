import { InstallReminder } from "@/features/install-app";
import { getCurrentUser } from "@/shared/auth/session";
import { TabMemory } from "@/shared/lib/tab-memory";
import { AccessGate } from "@/widgets/access-gate";
import { tabAccess } from "@/widgets/access-gate/server";
import { BottomNav } from "@/widgets/bottom-nav";

/** Общая рамка для вкладок приложения: экран + плавающее нижнее меню. Вкладки – только с доступом. */
export default async function TabsLayout({ children }: LayoutProps<"/">) {
  const [access, user] = await Promise.all([tabAccess(), getCurrentUser()]);
  return (
    <div className="flex flex-1 flex-col pb-[calc(max(var(--nav-bottom),var(--safe-bottom)-12px)+var(--nav-height))]">
      <div className="flex flex-1 flex-col">
        <AccessGate initial={access}><TabMemory key={user?.id}>{children}</TabMemory></AccessGate>
      </div>
      <BottomNav />
      {/* Вернулся в приложение через браузер – раз в 3 дня, не больше 3 раз, напоминаем про «Домой». */}
      <InstallReminder occasion="return" />
    </div>
  );
}
