import { isStaticPrototype } from "@/shared/config/env";
import { PracticePage } from "@/views/practice";
import { AccessGate } from "@/widgets/access-gate";
import { tabAccess } from "@/widgets/access-gate/server";

// На GitHub Pages нет сервера: страницы собираются заранее, а практики хранятся в базе.
// Там собираются страницы примеров («Мышление», «Внутренняя улыбка»), в приложении – любая практика по её номеру.
export function generateStaticParams() {
  return isStaticPrototype ? [{ id: "example" }, { id: "smile" }, { id: "awareness" }] : [];
}

export default async function Page({ params }: PageProps<"/practice/[id]">) {
  const { id } = await params;
  return (
    <AccessGate initial={await tabAccess()}>
      <PracticePage practiceId={id} />
    </AccessGate>
  );
}
