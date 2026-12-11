import { PushSubscriptionSync } from "@/features/phrase-notifications/ui/push-subscription-sync";
import { isStaff } from "@/shared/auth/roles";
import { getCurrentUser } from "@/shared/auth/session";
import { isStaticPrototype } from "@/shared/config/env";
import { TabMemory } from "@/shared/lib/tab-memory";
import { AccessGate } from "@/widgets/access-gate";
import { tabAccess } from "@/widgets/access-gate/server";

export default async function MemberLayout({ children }: LayoutProps<"/">) {
  const [access, user] = await Promise.all([tabAccess(), isStaticPrototype ? null : getCurrentUser()]);
  return (
    <AccessGate initial={access}>
      {user && !isStaff(user.role) && <PushSubscriptionSync userId={user.id} />}
      <TabMemory key={user?.id} owner={user?.id}>{children}</TabMemory>
    </AccessGate>
  );
}
