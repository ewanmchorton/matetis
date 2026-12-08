import { isStaticPrototype } from "@/shared/config/env";
import { LibraryPage } from "@/views/library";

export default async function Page({ searchParams }: PageProps<"/library/element">) {
  const from = isStaticPrototype ? undefined : (await searchParams).from;
  return <LibraryPage elementFrom={from === "program" ? "program" : "library"} />;
}
