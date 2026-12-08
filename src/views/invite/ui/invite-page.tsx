"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { rememberInvite } from "@/features/friend-invite";
import { request, type RequestError } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { useScreenBackground } from "@/shared/lib/use-screen-background";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

type Result = { status: "loading" } | { status: "error"; message: string };

/**
 * Ссылка-приглашение «/invite?code=…». Вошёл – сразу друзья, дальше профиль пригласившего.
 * Не вошёл – код запоминается, вход, и дружба записывается после него.
 */
function InviteContent() {
  const router = useRouter();
  const background = useScreenBackground("together");
  const code = useSearchParams().get("code") ?? "";
  const [result, setResult] = useState<Result>({ status: "loading" });

  useEffect(() => {
    if (isStaticPrototype) {
      router.replace(routes.auth);
      return;
    }
    if (!code) {
      // Код в адресе пропал – показываем ошибку вместо загрузки.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResult({ status: "error", message: "В ссылке нет приглашения. Попросите друга отправить её ещё раз." });
      return;
    }
    request<{ friend: { id: string } | null }>("/api/invite", { method: "POST", body: JSON.stringify({ code }) })
      .then(({ friend }) => router.replace(friend ? `${routes.person}/${friend.id}` : routes.profile))
      .catch((error: RequestError) => {
        if (error.status === 401) {
          rememberInvite(code);
          router.replace(routes.auth);
        } else {
          setResult({ status: "error", message: error.message });
        }
      });
  }, [code, router]);

  return (
    <ScreenLayout variant="page" background={background ? "08_together" : undefined} imageSrc={background} title="Приглашение">
      {result.status === "loading" ? (
        <GlassCard aria-hidden className="h-24 animate-pulse" />
      ) : (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(result.message)}
          </p>
        </GlassCard>
      )}
    </ScreenLayout>
  );
}

export function InvitePage() {
  return (
    <Suspense fallback={null}>
      <InviteContent />
    </Suspense>
  );
}
