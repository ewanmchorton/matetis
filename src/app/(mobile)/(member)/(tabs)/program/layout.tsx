import { Suspense } from "react";

import { getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { LaunchSplash } from "@/shared/ui/launch-splash/launch-splash";

export default async function ProgramLayout({ children }: LayoutProps<"/program">) {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const passedTest = user && await getMyCurrentType(user.id);
  if (!passedTest) return children;

  return (
    <LaunchSplash>
      <Suspense fallback={null}>{children}</Suspense>
    </LaunchSplash>
  );
}
