import { cookies } from "next/headers";
import { programSnapshotCookie } from "@/shared/lib/member-snapshots";
import { Suspense } from "react";
import { hasAccess } from "@/entities/access/server";
import { localHour } from "@/entities/daily-phrase";
import { getStartedProgram } from "@/entities/program/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { PhraseNotificationCard } from "@/features/phrase-notifications/ui/phrase-notification-card";
import { ProgramPage } from "@/views/program";

export default async function Program() {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const returning = user && (await cookies()).get(programSnapshotCookie)?.value === "1";
  const program = user && !returning && await hasAccess(user) ? await getStartedProgram(user.id) : null;
  const initialHour = program ? localHour(new Date(), program.timeZone) : null;
  return <>
    <ProgramPage initialProgram={program} initialHour={initialHour} />
    <Suspense fallback={null}><PhraseNotificationCard /></Suspense>
  </>;
}
