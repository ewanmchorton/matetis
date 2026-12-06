// Лента событий друзей, «Поддержать» и подборка людей из приложения. Только серверный код.
// Стадию чужого спутника не отдаём: спутника видит только сам человек.
import { and, desc, eq, gt, gte, inArray, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";

import { getPublicProfile, listFriends, type FriendshipStatus } from "@/entities/friendship/server";
import { todayFor } from "@/entities/program/server";
import { getCurrentTypeIds } from "@/entities/type-test-attempt/server";
import { db, feedEvent, feedReaction, friendRequest, jointPracticeMember, practiceMark, user } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

import { ACTIVE_DAYS, addDays, isComeback } from "../model/days";

export type FeedKind = (typeof feedEvent.$inferSelect)["kind"];

export type FeedItem = {
  id: string;
  kind: FeedKind;
  createdAt: string;
  author: { id: string; name: string; typeId: string | null };
  /** С кем прошли совместную практику. */
  partner: { id: string; name: string } | null;
  /** Я уже поддержал. */
  supported: boolean;
};

const FEED_LIMIT = 50;
const PEOPLE_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * После отметки практики: первая практика в жизни или возвращение после перерыва больше 7 дней.
 * Снятая потом отметка событие не убирает.
 */
export async function recordPracticeEvents(userId: string, now = new Date()) {
  const today = await todayFor(userId, now);
  const [previous] = await db
    .select({ day: practiceMark.day })
    .from(practiceMark)
    .where(and(eq(practiceMark.userId, userId), lt(practiceMark.day, today)))
    .orderBy(desc(practiceMark.day))
    .limit(1);
  if (!previous) {
    await db.insert(feedEvent).values({ userId, kind: "first_practice", createdAt: now }).onConflictDoNothing();
    return;
  }
  if (!isComeback(previous.day, today)) return;
  const [recent] = await db
    .select({ id: feedEvent.id })
    .from(feedEvent)
    .where(
      and(eq(feedEvent.userId, userId), eq(feedEvent.kind, "comeback"), gt(feedEvent.createdAt, new Date(now.getTime() - DAY_MS))),
    )
    .limit(1);
  if (!recent) await db.insert(feedEvent).values({ userId, kind: "comeback", createdAt: now });
}

/**
 * События друзей – новые сверху.
 * Совместную практику двух моих друзей показываем один раз, свою совместную – не показываем.
 */
export async function listFeed(viewerId: string): Promise<FeedItem[]> {
  const friends = await listFriends(viewerId);
  if (friends.length === 0) return [];
  const names = new Map(friends.map((friend) => [friend.id, friend.name]));
  const mine = db
    .select({ jointId: jointPracticeMember.jointId })
    .from(jointPracticeMember)
    .where(eq(jointPracticeMember.userId, viewerId));
  const events = await db
    .select()
    .from(feedEvent)
    .where(
      and(
        inArray(feedEvent.userId, [...names.keys()]),
        or(isNull(feedEvent.jointId), notInArray(feedEvent.jointId, mine)),
      ),
    )
    .orderBy(desc(feedEvent.createdAt))
    .limit(FEED_LIMIT);
  if (events.length === 0) return [];

  const jointIds = [...new Set(events.flatMap((event) => (event.jointId ? [event.jointId] : [])))];
  const [members, reactions, typeIds] = await Promise.all([
    jointIds.length === 0
      ? []
      : db
          .select({ jointId: jointPracticeMember.jointId, id: user.id, name: user.name })
          .from(jointPracticeMember)
          .innerJoin(user, eq(user.id, jointPracticeMember.userId))
          .where(inArray(jointPracticeMember.jointId, jointIds)),
    db
      .select({ eventId: feedReaction.eventId })
      .from(feedReaction)
      .where(and(eq(feedReaction.userId, viewerId), inArray(feedReaction.eventId, events.map((event) => event.id)))),
    getCurrentTypeIds([...names.keys()]),
  ]);
  const supported = new Set(reactions.map((row) => row.eventId));

  const seenJoints = new Set<string>();
  return events.flatMap((event): FeedItem[] => {
    if (event.jointId) {
      if (seenJoints.has(event.jointId)) return [];
      seenJoints.add(event.jointId);
    }
    const partner = event.jointId
      ? (members.find((member) => member.jointId === event.jointId && member.id !== event.userId) ?? null)
      : null;
    return [
      {
        id: event.id,
        kind: event.kind,
        createdAt: event.createdAt.toISOString(),
        author: {
          id: event.userId,
          name: names.get(event.userId) ?? "",
          typeId: typeIds.get(event.userId) ?? null,
        },
        partner: partner && { id: partner.id, name: partner.name },
        supported: supported.has(event.id),
      },
    ];
  });
}

/** Последние реакции на события самого человека. */
export async function listReceivedSupport(viewerId: string) {
  return db
    .select({
      eventId: feedEvent.id,
      kind: feedEvent.kind,
      supporterId: user.id,
      supporterName: user.name,
    })
    .from(feedEvent)
    .innerJoin(feedReaction, eq(feedReaction.eventId, feedEvent.id))
    .innerJoin(user, eq(user.id, feedReaction.userId))
    .where(eq(feedEvent.userId, viewerId))
    .orderBy(desc(feedReaction.createdAt), feedEvent.id, user.id)
    .limit(FEED_LIMIT);
}

export type ReceivedSupport = Awaited<ReturnType<typeof listReceivedSupport>>[number];

/** «Поддержать» событие друга или снять поддержку. Чужое событие, которое мне не видно, – не найдено. */
export async function supportEvent(viewerId: string, eventId: unknown, on: boolean) {
  const notFound = new AppError("not_found", "Событие не найдено");
  if (typeof eventId !== "string" || !/^[0-9a-f-]{36}$/i.test(eventId)) throw notFound;
  const [event] = await db
    .select({ id: feedEvent.id, userId: feedEvent.userId })
    .from(feedEvent)
    .where(eq(feedEvent.id, eventId));
  if (!event) throw notFound;
  if ((await getPublicProfile(viewerId, event.userId))?.friendship !== "friend") throw notFound;
  if (on) {
    await db.insert(feedReaction).values({ eventId: event.id, userId: viewerId }).onConflictDoNothing();
  } else {
    await db.delete(feedReaction).where(and(eq(feedReaction.eventId, event.id), eq(feedReaction.userId, viewerId)));
  }
  return { supported: on };
}

export type SuggestedPerson = {
  id: string;
  name: string;
  typeId: string | null;
  friendship: FriendshipStatus;
};

/**
 * «Люди в МАТЭТИС»: несколько случайных людей, которые отмечали практики за последние 7 дней.
 * Друзей и тех, с кем уже висит запрос в любую сторону, здесь нет.
 */
export async function suggestPeople(viewerId: string, now = new Date()): Promise<SuggestedPerson[]> {
  const since = addDays(await todayFor(viewerId, now), 1 - ACTIVE_DAYS);
  const related = db
    .select({ id: sql<string>`case when ${friendRequest.fromUserId} = ${viewerId} then ${friendRequest.toUserId} else ${friendRequest.fromUserId} end` })
    .from(friendRequest)
    .where(
      and(
        or(eq(friendRequest.fromUserId, viewerId), eq(friendRequest.toUserId, viewerId)),
        inArray(friendRequest.status, ["pending", "accepted"]),
      ),
    );
  const active = db
    .select({ userId: practiceMark.userId })
    .from(practiceMark)
    .where(gte(practiceMark.day, since));
  const people = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(
      and(
        ne(user.id, viewerId),
        eq(user.role, "user"),
        ne(user.name, ""),
        inArray(user.id, active),
        notInArray(user.id, related),
      ),
    )
    .orderBy(sql`random()`)
    .limit(PEOPLE_LIMIT);
  const typeIds = await getCurrentTypeIds(people.map((person) => person.id));
  return people.map((person) => ({ ...person, typeId: typeIds.get(person.id) ?? null, friendship: "none" }));
}
