import { Suspense } from "react";
import { hasAccess } from "@/entities/access/server";
import { getStartedProgram } from "@/entities/program/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { PhraseNotificationCard } from "@/features/phrase-notifications/ui/phrase-notification-card";
import { ProgramPage } from "@/views/program";

export default async function Program() {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const program = user && await hasAccess(user) ? await getStartedProgram(user.id) : null;
  return <>
    <ProgramPage initialProgram={program} />
    <Suspense fallback={null}><PhraseNotificationCard /></Suspense>
  </>;
}
