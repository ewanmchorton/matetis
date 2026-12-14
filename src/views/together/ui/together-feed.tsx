"use client";

import Link from "next/link";
import { useState } from "react";

import { CompanionAvatar } from "@/entities/companion";
import type { FeedItem, SuggestedPerson } from "@/entities/together/server";
import { appPath } from "@/shared/config/app-path";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";

import { JointEventAvatar } from "./joint-event-avatar";

const INITIAL_EVENT_COUNT = 4;

const eventDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });

function eventCopy(item: FeedItem) {
  if (item.kind === "first_practice") return { tag: "Первая практика", who: item.author.name, text: "впервые занимается." };
  if (item.kind === "comeback") {
    return { tag: "Снова в практике", who: item.author.name, text: "возвращается к практике." };
  }
  const partner = item.partner?.name;
  return {
    tag: "Совместная практика",
    who: partner ? `${item.author.name} и ${partner}` : item.author.name,
    text: partner ? "прошли практику вместе." : "и друг прошли практику вместе.",
  };
}

function supportCopy({ latestName, others }: NonNullable<FeedItem["mySupport"]>) {
  if (others === 0) return `Поддержали: ${latestName}`;
  const few = new Intl.PluralRules("ru").select(others) === "few";
  return `Поддержали ${latestName} и ещё ${others} ${few ? "человека" : "человек"}`;
}

/** События друзей: кто что сделал, метка вида и кнопка «Поддержать». */
export function TogetherFeed({
  feed,
  pending,
  onSupport,
}: {
  feed: FeedItem[];
  pending: boolean;
  onSupport: (eventId: string, on: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? feed : feed.slice(0, INITIAL_EVENT_COUNT);
  return (
    <section className="space-y-3" aria-labelledby="feed-title">
      <TextGlow kind="section">
        <h2 id="feed-title" className="type-section">
          События
        </h2>
      </TextGlow>
      {feed.length === 0 ? (
        <TextGlow kind="text">
          <p className="type-secondary text-muted-foreground">
            {typograph("Пока тихо. Здесь появятся важные события друзей.")}
          </p>
        </TextGlow>
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => {
            const copy = eventCopy(item);
            const own = item.mySupport !== undefined;
            const avatar = item.kind === "joint_completed" && item.partner ? (
              <JointEventAvatar author={item.author} partner={item.partner} />
            ) : (
              <CompanionAvatar bare name={item.author.name} typeId={item.author.typeId} className="size-11" />
            );
            return (
              <li key={item.id}>
                <GlassCard className="space-y-3">
                  <div className="flex items-start gap-3">
                    {own ? (
                      <span className="shrink-0">{avatar}</span>
                    ) : (
                      <Link href={`${routes.person}/${item.author.id}`} aria-label={item.author.name} className="shrink-0">
                        {avatar}
                      </Link>
                    )}
                    <div className="min-w-0 space-y-2">
                      <p className="type-body">
                        <span className="font-semibold">{copy.who}</span> {typograph(copy.text)}
                      </p>
                      <p className="type-caption text-muted-foreground">
                        <time dateTime={item.createdAt}>{eventDate.format(new Date(item.createdAt))}</time>
                        {" • "}{copy.tag}
                      </p>
                    </div>
                  </div>
                  {own ? (
                    item.mySupport && (
                      <p className="type-caption text-muted-foreground">
                        {typograph(supportCopy(item.mySupport))}
                      </p>
                    )
                  ) : (
                    <Button
                      variant="ghost"
                      aria-pressed={item.supported}
                      disabled={pending}
                      className="h-11 rounded-full border-0 p-0 text-muted-foreground hover:bg-transparent hover:text-muted-foreground"
                      onClick={() => onSupport(item.id, !item.supported)}
                    >
                      <span className={cn(
                        "inline-flex h-9 items-center gap-2 rounded-full border px-3 type-caption",
                        item.supported ? "border-current/30 bg-current/10" : "border-white/60 bg-background/40",
                      )}>
                        <span
                          aria-hidden="true"
                          className="h-5 w-7 bg-current"
                          style={{ mask: `url(${appPath("/support-lotus.png")}) center / contain no-repeat` }}
                        />
                        {item.supported ? "Вы поддержали" : "Поддержать"}
                      </span>
                    </Button>
                  )}
                </GlassCard>
              </li>
            );
          })}
        </ul>
      )}
      {!expanded && feed.length > INITIAL_EVENT_COUNT && (
        <div className="flex justify-center">
          <Button variant="outline" size="cta-sm" onClick={() => setExpanded(true)}>Показать ещё</Button>
        </div>
      )}
    </section>
  );
}

/** Рекомендации людей. */
export function TogetherPeople({ people }: { people: SuggestedPerson[] }) {
  return (
    <section className="space-y-3" aria-labelledby="people-title">
      <TextGlow kind="section">
        <h2 id="people-title" className="type-section">
          Люди в МАТЭТИС
        </h2>
      </TextGlow>
      {people.length > 0 && (
        <GlassCard>
          <ul aria-label="Рекомендации" className="-mx-1 flex justify-start gap-2 overflow-x-auto px-1">
            {people.map((person) => (
              <li key={person.id} className="w-16 shrink-0">
                <Link
                  href={`${routes.person}/${person.id}`}
                  aria-label={person.name}
                  className="flex flex-col items-center gap-1.5"
                >
                  <CompanionAvatar bare name={person.name} typeId={person.typeId} />
                  <span className="w-full truncate text-center type-caption text-foreground" title={person.name}>
                    {person.name.trim().split(/\s+/)[0] ?? person.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </section>
  );
}
