"use client";

import { InstallSheet } from "@/features/install-app";
import { ScreenLayout } from "@/widgets/screen-layout";

/** Экран в списке прототипа: уведомление установки для iPhone, открыто сразу. */
export default function InstallPreviewPage() {
  return (
    <ScreenLayout variant="page" background="04_earth_01_program" title="Программа">
      <InstallSheet reminder device="iphone" open onOpenChange={() => {}} />
    </ScreenLayout>
  );
}
