import { Suspense } from "react";
import { PhraseNotificationCard } from "@/features/phrase-notifications/ui/phrase-notification-card";
import { ProgramPage } from "@/views/program";

export default function Program() {
  return <>
    <ProgramPage />
    <Suspense fallback={null}><PhraseNotificationCard /></Suspense>
  </>;
}
