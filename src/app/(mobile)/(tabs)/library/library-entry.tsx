import { getCurrentUser } from "@/shared/auth/session";
import { isStaticPrototype } from "@/shared/config/env";
import { LibraryPage } from "@/views/library";

export async function LibraryEntry({ elementFrom }: { elementFrom?: "program" | "library" }) {
  if (isStaticPrototype || !(await getCurrentUser())) return <LibraryPage elementFrom={elementFrom} />;

  const [{ currentElementPictures }, { libraryCatalog }] = await Promise.all([
    import("@/entities/element/server"),
    import("@/entities/library/server"),
  ]);
  const [pictures, catalog] = await Promise.all([currentElementPictures(), libraryCatalog()]);

  return <LibraryPage elementFrom={elementFrom} initialPictures={pictures} initialCatalog={catalog} />;
}
