import { firstLoad } from "@/shared/lib/first-load";
import { ProfilePage, ProfileSeed } from "@/views/profile";
import { initialProfile } from "@/views/profile/server";

export default async function Profile() {
  return (
    <ProfileSeed value={(await firstLoad()) ? await initialProfile() : null}>
      <ProfilePage />
    </ProfileSeed>
  );
}
