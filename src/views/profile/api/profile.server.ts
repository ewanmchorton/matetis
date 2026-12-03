import { hasAccess } from "@/entities/access/server";
import { getMyBirthReading } from "@/entities/birth-reading/server";
import { listFriends, listIncomingRequests } from "@/entities/friendship/server";
import { getMySettings } from "@/entities/person-settings/server";
import { getCompanionStage, listMyJournal } from "@/entities/program/server";
import { getCurrentTypeIds, getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser } from "@/shared/auth/session";
import { contactOf } from "@/shared/auth/contact";
import { isStaticPrototype } from "@/shared/config/env";
import { asJson } from "@/shared/lib/as-json";

import type { JournalNote } from "../model/journal";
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

export type InitialProfile = { profile: ProfileData; journal: JournalNote[] };

/** Профиль и журнал для страницы. null – экран загрузит их сам (нет входа, нет доступа, Pages). */
export async function initialProfile(): Promise<InitialProfile | null> {
  if (isStaticPrototype) return null;
  const user = await getCurrentUser();
  if (!user || !(await hasAccess(user))) return null;
  const [profile, journal] = await Promise.all([getMyProfile(user), listMyJournal(user.id)]);
  return asJson<InitialProfile>({ profile, journal });
}
