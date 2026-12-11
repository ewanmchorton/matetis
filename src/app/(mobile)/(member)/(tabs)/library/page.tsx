import { currentElementPictures } from "@/entities/element/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { LibraryPage } from "@/views/library";

export default async function Page() {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const pictures = user ? await currentElementPictures() : null;
  const background = pictures ? pictures.element?.url ?? pictures.main?.url ?? null : undefined;
  return <LibraryPage initialBackground={background} />;
}
