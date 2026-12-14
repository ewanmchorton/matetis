import type { FeedItem, InviteOptions, SuggestedPerson, Together } from "@/entities/together/server";

/** Состояния вкладки, как в макете дизайнера. Только для сайта без сервера. */
export const demoKinds = [
  "invite",
  "active",
  "waiting",
  "monthly",
  "monthly-stranger",
  "completed",
  "quiet",
  "friend-request",
  "people",
] as const;

export type DemoKind = (typeof demoKinds)[number];

export function isDemoKind(value: string | null): value is DemoKind {
  return demoKinds.some((kind) => kind === value);
}

const practice = { id: "loyalty", title: "Медитация на качество «Верность»" };
const marina = { id: "marina", name: "Марина", typeId: "t1", isFriend: true };
const pavel = { id: "pavel", name: "Павел", typeId: "t6", isFriend: false };

const feed: FeedItem[] = [
  {
    id: "demo-first",
    kind: "first_practice",
    createdAt: "2026-11-17T12:00:00.000Z",
    author: { id: "svetlana", name: "Светлана", typeId: "t3" },
    partner: null,
    supported: false,
  },
  {
    id: "demo-joint",
    kind: "joint_completed",
    createdAt: "2026-11-16T12:00:00.000Z",
    author: { id: "marina", name: "Марина", typeId: "t1" },
    partner: { id: "igor", name: "Игорь", typeId: "t2" },
    supported: false,
  },
  {
    id: "demo-back",
    kind: "comeback",
    createdAt: "2026-11-15T12:00:00.000Z",
    author: { id: "denis", name: "Денис", typeId: "t4" },
    partner: null,
    supported: true,
  },
  {
    id: "demo-anna-first",
    kind: "first_practice",
    createdAt: "2026-11-14T12:00:00.000Z",
    author: { id: "anna", name: "Анна", typeId: "t5" },
    partner: null,
    supported: false,
  },
  {
    id: "demo-vera-joint",
    kind: "joint_completed",
    createdAt: "2026-11-13T12:00:00.000Z",
    author: { id: "vera", name: "Вера", typeId: "t2" },
    partner: { id: "dina", name: "Дина", typeId: "t3" },
    supported: false,
  },
];

const people: SuggestedPerson[] = [
  { id: "marina", name: "Марина", typeId: "t1", friendship: "none" },
  { id: "igor", name: "Игорь", typeId: "t2", friendship: "none" },
  { id: "svetlana", name: "Светлана", typeId: "t3", friendship: "none" },
  { id: "denis", name: "Денис", typeId: "t4", friendship: "none" },
];

/** Когда друзья есть: под лентой – те, кто ещё не в друзьях. */
const strangers: SuggestedPerson[] = [
  { id: "pavel", name: "Павел", typeId: "t6", friendship: "none" },
  { id: "tatiana", name: "Татьяна", typeId: "t4", friendship: "none" },
  { id: "kat", name: "Кэт", typeId: "t2", friendship: "none" },
];

/** Какое состояние показать. Без параметра – приглашение, как на первом макете. */
export function demoTogether(kind: DemoKind = "invite"): Together {
  const withFeed = {
    hasFriends: true,
    friends: demoFriends.map(({ id, name, typeId }) => ({ id, name, typeId })),
    incoming: kind === "friend-request" ? [{ id: "olga", name: "Ольга" }] : [],
    feed: [
      {
        id: "demo-my-first",
        kind: "first_practice" as const,
        createdAt: "2026-11-18T12:00:00.000Z",
        author: { id: "demo-me", name: "Ваня", typeId: null },
        partner: null,
        supported: false,
        mySupport: { latestName: marina.name, others: 2 },
      },
      ...feed,
    ],
    people: strangers,
  };
  if (kind === "quiet" || kind === "friend-request") return { card: null, canInvite: true, ...withFeed };
  if (kind === "people") return { card: null, canInvite: false, hasFriends: false, friends: [], incoming: [], feed: [], people };
  if (kind === "active") {
    return {
      ...withFeed,
      canInvite: false,
      card: {
        id: "demo-active",
        kind: "active",
        practice,
        partner: marina,
        startsOn: "2026-11-18",
        endsOn: "2026-11-24",
        myDone: false,
        partnerDone: true,
      },
    };
  }
  if (kind === "waiting") {
    return {
      ...withFeed,
      canInvite: false,
      card: { id: "demo-waiting", kind: "outgoing", practice, partner: marina, answerBy: "2099-01-01T00:00:00.000Z" },
    };
  }
  if (kind === "monthly" || kind === "monthly-stranger") {
    return {
      ...withFeed,
      canInvite: false,
      card: {
        id: "demo-monthly",
        kind: "monthly",
        practice,
        partner: kind === "monthly" ? marina : pavel,
        iAccepted: false,
        answerBy: "2099-01-01T00:00:00.000Z",
      },
    };
  }
  if (kind === "completed") {
    return {
      ...withFeed,
      canInvite: true,
      card: { id: "demo-completed", kind: "completed", practice, partner: marina },
    };
  }
  return {
    ...withFeed,
    canInvite: false,
    card: { id: "demo-invite", kind: "incoming", practice, partner: marina, answerBy: "2099-01-01T00:00:00.000Z" },
  };
}

const demoFriends = [
  { id: "marina", name: "Марина", typeId: "t1", busy: false },
  { id: "igor", name: "Игорь", typeId: "t2", busy: true },
  { id: "svetlana", name: "Светлана", typeId: "t3", busy: false },
  { id: "denis", name: "Денис", typeId: "t4", busy: false },
  { id: "anna", name: "Анна", typeId: "t5", busy: false },
  { id: "boris", name: "Борис", typeId: "t6", busy: false },
  { id: "vera", name: "Вера", typeId: "t2", busy: false },
  { id: "dina", name: "Дина", typeId: "t3", busy: false },
];

const demoPractices = [practice, { id: "smile", title: "Внутренняя улыбка" }];

export function demoOptions(friendId?: string, people: Together["friends"] = []): InviteOptions {
  const friends = people.map((person) => ({ ...person, busy: demoFriends.some((item) => item.id === person.id && item.busy) }));
  const friend = friends.find((item) => item.id === friendId);
  return { friends, practices: friend && !friend.busy ? demoPractices : [] };
}
