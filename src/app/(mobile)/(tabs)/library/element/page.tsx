import { isStaticPrototype } from "@/shared/config/env";
import { LibraryEntry } from "../library-entry";

export default async function Page({ searchParams }: PageProps<"/library/element">) {
  const from = isStaticPrototype ? undefined : (await searchParams).from;
  return <LibraryEntry elementFrom={from === "program" ? "program" : "library"} />;
}
