import { getCurrentUser } from "@/shared/auth/session";
import { isStaticPrototype } from "@/shared/config/env";
import { LibraryPage } from "@/views/library";

export default async function Page() {
  if (isStaticPrototype || !(await getCurrentUser())) return <LibraryPage />;

  const [{ currentElementPictures }, { libraryCatalog }] = await Promise.all([
    import("@/entities/element/server"),
    import("@/entities/library/server"),
  ]);
  const [pictures, catalog] = await Promise.all([currentElementPictures(), libraryCatalog()]);

  return <LibraryPage initialPictures={pictures} initialCatalog={catalog} />;
}
