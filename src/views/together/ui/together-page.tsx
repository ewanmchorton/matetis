"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import type { JointCard } from "@/entities/together/server";
import { InviteFriendButton } from "@/features/friend-invite";
import { InviteSheet } from "@/features/invite-practice";
import { useScreenBackground } from "@/shared/lib/use-screen-background";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { ScreenLayout } from "@/widgets/screen-layout";

import { useTogether } from "../api/together-api";
import { PeopleSearch } from "./people-search";
import { JointCardView } from "./joint-card";
import { TogetherFeed, TogetherPeople } from "./together-feed";
import { TogetherFriends } from "./together-friends";

/** Почему сейчас нельзя предложить новую практику. */
function inviteHint(card: JointCard | null): string | null {
  if (!card) return null;
  if (card.kind === "incoming" || (card.kind === "monthly" && !card.iAccepted)) {
    return "Сначала ответьте на карточку сверху.";
  }
  if (card.kind === "outgoing" || (card.kind === "monthly" && card.iAccepted)) {
    return "Ждём ответа.";
  }
  if (card.kind === "active") return "У вас уже идёт совместная практика.";
  return null;
}

function TogetherLoading({ imageSrc }: { imageSrc?: string | null }) {
  return (
    <ScreenLayout variant="page" background="08_together" imageSrc={imageSrc} title="Вместе">
      {imageSrc === undefined && <GlassCard aria-hidden className="h-48 animate-pulse" />}
    </ScreenLayout>
  );
}

type BackgroundProps = { initialBackground?: string | null };

function TogetherWithLink({ initialBackground }: BackgroundProps) {
  const friend = useSearchParams().get("friend") ?? undefined;
  return <TogetherContent key={friend} friendId={friend} initialBackground={initialBackground} />;
}

/**
 * Вкладка «Вместе». `?friend=` читается в браузере (через Suspense),
 * потому что статический сайт-макет не может читать адрес на сервере.
 */
export function TogetherPage({ initialBackground }: BackgroundProps = {}) {
  return (
    <Suspense fallback={<TogetherLoading imageSrc={initialBackground} />}>
      <TogetherWithLink initialBackground={initialBackground} />
    </Suspense>
  );
}

/** Карточка практики, события друзей и предложение новой. */
function TogetherContent({ friendId, initialBackground }: BackgroundProps & { friendId?: string }) {
  const background = useScreenBackground("together", initialBackground);
  const together = useTogether();
  const [manualOpen, setManualOpen] = useState(false);
  const [autoClosed, setAutoClosed] = useState(false);
  const inviteOpen = manualOpen || (!!friendId && !autoClosed && together.state.status === "ready");

  function setInviteOpen(open: boolean) {
    setManualOpen(open);
    if (!open) setAutoClosed(true);
  }

  const ready = together.state.status === "ready" ? together.state.data : null;
  const demo = together.state.status === "ready" && together.state.demo;
  const hint = ready && !ready.canInvite ? inviteHint(ready.card) : null;

  if (together.state.status === "loading") return <TogetherLoading imageSrc={background} />;

  return (
    <ScreenLayout variant="page" background={background ? "08_together" : undefined} imageSrc={background} title="Вместе">
      {together.state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(together.state.message)}
          </p>
        </GlassCard>
      )}
      {together.actionError && (
        <TextGlow kind="text">
          <p role="alert" className="type-secondary text-destructive">
            {typograph(together.actionError)}
          </p>
        </TextGlow>
      )}

      {ready && (ready.incoming.length > 0 || ready.friends.length > 0) && (
        <TogetherFriends
          friends={ready.friends}
          incoming={ready.incoming}
          pending={together.pending}
          onAnswer={(id, action) => void together.answerRequest(id, action)}
        />
      )}

      {ready?.card && (
        <JointCardView
          card={ready.card}
          asked={together.asked.includes(ready.card.partner.id)}
          pending={together.pending}
          onAnswer={(accept) => void together.answer(accept)}
          onCancel={() => void together.cancel()}
          onDismiss={() => void together.dismiss()}
          onMark={(done) => void together.mark(done)}
          onAddFriend={() => void together.addFriend(ready.card!.partner.id)}
        />
      )}

      {ready?.canInvite && (
        <Button size="cta" disabled={together.pending} onClick={() => setInviteOpen(true)}>
          Предложить практику
        </Button>
      )}

      {ready && <GlassCard><PeopleSearch demo={demo} /></GlassCard>}

      {ready && (ready.hasFriends || ready.feed.length > 0) && (
        <TogetherFeed feed={ready.feed} pending={together.pending} onSupport={(id, on) => void together.support(id, on)} />
      )}

      {ready && <TogetherPeople people={ready.people} />}

      {ready && <InviteFriendButton />}

      <InviteSheet
        open={inviteOpen}
        friendId={friendId}
        pending={together.pending}
        onOpenChange={setInviteOpen}
        blocked={hint}
        loadOptions={together.loadOptions}
        onInvite={async (friend, practice) => {
          if (await together.invite(friend, practice)) setInviteOpen(false);
        }}
      />
    </ScreenLayout>
  );
}
