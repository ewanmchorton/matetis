import { isStaticPrototype } from "@/shared/config/env";
import { PracticePage } from "@/views/practice";

// На GitHub Pages нет сервера: страницы собираются заранее, а практики хранятся в базе.
// Там собираются страницы примеров («Мышление», «Внутренняя улыбка»), в приложении – любая практика по её номеру.
export const generateStaticParams = isStaticPrototype
  ? () => [{ id: "example" }, { id: "smile" }, { id: "awareness" }, { id: "meditation" }]
  : undefined;

export default async function Page({ params }: PageProps<"/practice/[id]">) {
  const { id } = await params;
  return <PracticePage key={id} practiceId={id} />;
}
