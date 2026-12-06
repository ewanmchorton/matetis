import { getMyBirthReading } from "@/entities/birth-reading/server";
import { listFriends, listIncomingRequests } from "@/entities/friendship/server";
import { getMySettings } from "@/entities/person-settings/server";
import { getCompanionStage } from "@/entities/program/server";
import { getCurrentTypeIds, getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser } from "@/shared/auth/session";
import { contactOf } from "@/shared/auth/contact";

import type { ProfileData } from "../model/types";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Данные экрана «Профиль»: имя, почта или ник в Telegram, тип, дата рождения, спутник, настройки, друзья и входящие запросы. */
export async function getMyProfile(user: SignedInUser): Promise<ProfileData> {
  const [settings, friends, incoming, type, reading] = await Promise.all([
    getMySettings(user.id),
    listFriends(user.id),
    listIncomingRequests(user.id),
    getMyCurrentType(user.id),
    getMyBirthReading(user.id),
  ]);
  const [companionStage, typeIds] = await Promise.all([
    getCompanionStage(user.id),
    getCurrentTypeIds(friends.map((friend) => friend.id)),
  ]);
  return {
    me: {
      name: user.name,
      contact: contactOf(user),
      companionStage,
      typeId: type?.id ?? null,
      birthDate: reading?.birthDate ?? null,
    },
    settings,
    friends: friends.map(({ id, name }) => ({ id, name, typeId: typeIds.get(id) ?? null })),
    incoming: incoming.map(({ id, name }) => ({ id, name })),
  };
}
