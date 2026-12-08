"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CompanionAvatar } from "@/entities/companion";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { useScreenBackground } from "@/shared/lib/use-screen-background";
import { BackButton } from "@/shared/ui/back-button";
import { Button, buttonVariants } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

import { usePerson, type FriendAction, type PersonProfile } from "../api/person-api";

/** Профиль другого человека: меркаба, имя и дружба. Спутника не показываем, чтобы не было сравнения. */
export function PersonPage({ personId }: { personId: string }) {
  const router = useRouter();
  const background = useScreenBackground("together");
  const { state, actionError, act } = usePerson(personId);
  const title = state.status === "ready" ? state.profile.person.name : "Профиль";

  return (
    <ScreenLayout
      variant="page"
      background={background ? "08_together" : undefined}
      imageSrc={background}
      title={title}
      clearNav
      actions={
        <BackButton
          onClick={() => (window.history.length > 1 ? router.back() : router.push(routes.profile))}
        />
      }
    >
      {state.status === "loading" && <GlassCard aria-hidden className="h-80 animate-pulse" />}
      {(state.status === "not-found" || state.status === "error") && (
        <GlassCard className="space-y-3">
          <p className="type-secondary text-muted-foreground">
            {state.status === "not-found" ? "Профиль недоступен." : "Не удалось открыть профиль. Попробуйте позже."}
          </p>
          <Link href={routes.together} className={buttonVariants({ size: "cta", variant: "outline" })}>
            Во «Вместе»
          </Link>
        </GlassCard>
      )}
      {state.status === "ready" && (
        <GlassCard className="space-y-4">
          <div className="flex justify-center pt-2" aria-hidden>
            <CompanionAvatar bare name={state.profile.person.name} typeId={state.profile.typeId} className="size-40" />
          </div>
          <FriendshipActions profile={state.profile} onAction={(action) => void act(action)} />
          {actionError && (
            <p role="alert" className="type-caption text-destructive">
              {typograph(actionError)}
            </p>
          )}
        </GlassCard>
      )}
    </ScreenLayout>
  );
}

function FriendshipActions({ profile, onAction }: { profile: PersonProfile; onAction: (action: FriendAction) => void }) {
  switch (profile.friendship) {
    case "none":
      return (
        <Button size="cta" onClick={() => onAction("send")}>
          Добавить в друзья
        </Button>
      );
    case "outgoing":
      return (
        <div className="space-y-3">
          <p className="type-secondary text-muted-foreground">Запрос отправлен.</p>
          <Button size="cta" variant="outline" onClick={() => onAction("cancel")}>
            Отменить запрос
          </Button>
        </div>
      );
    case "incoming":
      return (
        <div className="space-y-3">
          <p className="type-secondary text-foreground">
            {typograph(`${profile.person.name} хочет добавить вас в друзья`)}
          </p>
          <div className="flex gap-3">
            <Button size="cta" className="flex-1" onClick={() => onAction("accept")}>
              Принять
            </Button>
            <Button size="cta" variant="outline" className="flex-1" onClick={() => onAction("decline")}>
              Отклонить
            </Button>
          </div>
        </div>
      );
    case "friend":
      return (
        <div className="space-y-3">
          <p className="type-secondary text-muted-foreground">Вы друзья.</p>
          <Link
            href={`${routes.together}?friend=${profile.person.id}`}
            className={buttonVariants({ size: "cta", variant: "outline" })}
          >
            Предложить практику
          </Link>
          <Button size="cta" variant="ghost" className="text-muted-foreground" onClick={() => onAction("remove")}>
            Удалить из друзей
          </Button>
        </div>
      );
  }
}
