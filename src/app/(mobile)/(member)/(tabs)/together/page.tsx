import { currentTabBackgrounds } from "@/entities/element/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { TogetherPage } from "@/views/together";

export default async function Together() {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const backgrounds = user ? await currentTabBackgrounds() : null;
  return <TogetherPage initialBackground={backgrounds?.together} />;
}
