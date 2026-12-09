"use client";

import Link from "next/link";

import { CompanionAvatar } from "@/entities/companion";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";
import { CardInset, GlassCard } from "@/shared/ui/glass-card";

import { TextGlow } from "@/shared/ui/text-glow";

import type { Together } from "@/entities/together/server";

/** Под аватаром – только имя: фамилия не помещается. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

function FriendAvatar({ person }: { person: Together["friends"][number] }) {
  return (
    <li className="w-16 shrink-0">
      <Link href={`${routes.person}/${person.id}`} className="flex flex-col items-center gap-1.5">
        <CompanionAvatar bare name={person.name} typeId={person.typeId} />
        <span className="w-full truncate text-center type-caption text-foreground" title={person.name}>
          {firstName(person.name)}
        </span>
      </Link>
    </li>
  );
}

export function TogetherFriends({ friends, incoming, pending, onAnswer }: {
  friends: Together["friends"];
  incoming: Together["incoming"];
  pending: boolean;
  onAnswer: (personId: string, action: "accept" | "decline") => void;
}) {
  return (
    <>
      {incoming.length > 0 && (
        <section className="space-y-3" aria-labelledby="friend-requests-title">
          <TextGlow kind="section"><h2 id="friend-requests-title" className="type-section">Заявки в друзья</h2></TextGlow>
          {incoming.map((person) => (
            <CardInset key={person.id} className="space-y-3 border border-primary/10 bg-primary/8">
              <p className="type-secondary text-foreground">{typograph(`${person.name} хочет добавить вас в друзья`)}</p>
              <div className="flex flex-wrap gap-3">
                <Button size="cta-sm" disabled={pending} onClick={() => onAnswer(person.id, "accept")}>Принять</Button>
                <Button size="cta-sm" variant="outline" disabled={pending} onClick={() => onAnswer(person.id, "decline")}>
                  Отклонить
                </Button>
              </div>
            </CardInset>
          ))}
        </section>
      )}
      {friends.length > 0 && (
        <section className="space-y-3" aria-labelledby="friends-title">
          <TextGlow kind="section"><h2 id="friends-title" className="type-section">Друзья</h2></TextGlow>
          <GlassCard>
            <ul aria-label="Друзья" className="-mx-1 flex justify-start gap-2 overflow-x-auto px-1 pb-3 -mb-3">
              {friends.map((person) => <FriendAvatar key={person.id} person={person} />)}
            </ul>
          </GlassCard>
        </section>
      )}
    </>
  );
}
