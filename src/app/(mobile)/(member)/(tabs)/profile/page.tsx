import { currentTabBackgrounds } from "@/entities/element/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { ProfilePage } from "@/views/profile";

export default async function Profile() {
  const user = isStaticPrototype ? null : await getCurrentUser();
  const backgrounds = user ? await currentTabBackgrounds() : null;
  return <ProfilePage initialBackground={backgrounds?.profile} />;
}
