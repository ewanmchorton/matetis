import { firstLoad } from "@/shared/lib/first-load";
import { ProfilePage, ProfileSeed } from "@/views/profile";
import { initialProfile } from "@/views/profile/server";

import { initialBackground } from "../initial-background";

export default async function Profile() {
  const [profile, background] = await Promise.all([
    firstLoad().then((fromStart) => fromStart ? initialProfile() : null),
    initialBackground("profile"),
  ]);
  return (
    <ProfileSeed value={profile}>
      <ProfilePage initialBackground={background} />
    </ProfileSeed>
  );
}
