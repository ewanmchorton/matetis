"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { CompanionAvatar, CompanionImage } from "@/entities/companion";
import { getPersonType } from "@/entities/person-type";
import { PhraseSettings } from "@/features/phrase-notifications";
import { enableOnDevice } from "@/features/phrase-notifications/model/device";
import { syncOfflineMarks } from "@/entities/program/api/offline-marks";
import { clearMemberSnapshots } from "@/shared/lib/member-snapshots";
import { authClient } from "@/shared/auth/client";
import { isTelegramContact } from "@/shared/auth/contact";
import { appPath } from "@/shared/config/app-path";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { useScreenBackground } from "@/shared/lib/use-screen-background";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

import { useJournal } from "../api/journal-api";
import { useProfile } from "../api/profile-api";
import { EditableSetting } from "./editable-setting";
import { ProfileJournal } from "./profile-journal";

const checkboxClass = "size-6 rounded-md border-primary/40 bg-background/70 [&_svg]:size-4!";

export function ProfilePage({ initialBackground }: { initialBackground?: string | null } = {}) {
  const router = useRouter();
  const background = useScreenBackground("profile", initialBackground);
  const { state, actionError, setActionError, setPhraseSettings, setName, setBirthDate } = useProfile();
  const journal = useJournal();

  useEffect(() => {
    if (state.status === "signed-out") router.replace(routes.auth);
  }, [state.status, router]);

  async function signOut() {
    if (isStaticPrototype) {
      router.push(routes.auth);
      return;
    }
    if (!navigator.onLine) {
      setActionError("Для выхода из аккаунта нужен интернет.");
      return;
    }
    try {
      await syncOfflineMarks();
    } catch {
      setActionError("Не удалось отправить отметки. Проверьте интернет перед выходом.");
      return;
    }
    const result = await authClient.signOut();
    if (result.error) {
      setActionError(result.error.message ?? "Не удалось выйти. Попробуйте ещё раз.");
      return;
    }
    clearMemberSnapshots();
    window.location.replace(appPath(routes.auth));
  }

  if (state.status === "loading" || journal.status === "loading") {
    return (
      <ScreenLayout variant="page" background="09_profile" imageSrc={background} title="Профиль">
        {initialBackground === undefined && <GlassCard aria-hidden className="h-96 animate-pulse" />}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout variant="page" background={background ? "09_profile" : undefined} imageSrc={background} title="Профиль">
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}

      {state.status === "ready" ? (
        <GlassCard aria-label="Ваш профиль" className="space-y-4">
          <div className="flex flex-col items-center">
            <CompanionImage stage={state.data.me.companionStage} className="size-52" />
            <h2 className="mt-2 text-center type-section">{state.data.me.name}</h2>
          </div>
          {state.demo && !isStaticPrototype && (
            <p className="type-caption text-muted-foreground">{typograph("Вы не вошли – показаны демо-данные.")}</p>
          )}
          {actionError && (
            <p role="alert" className="type-caption text-destructive">
              {typograph(actionError)}
            </p>
          )}
        </GlassCard>
      ) : null}

      {state.status === "ready" && <PersonTypeCard typeId={state.data.me.typeId} name={state.data.me.name} />}

      <ProfileJournal state={journal} />

      {state.status === "ready" && (
        <Reminders
          morning={state.data.settings.morningReminder}
          evening={state.data.settings.eveningReminder}
          onChange={async (changes) => {
            await setPhraseSettings(changes);
            const turnedOn = changes.morningReminder === true || changes.eveningReminder === true;
            if (turnedOn && !state.demo) {
              try {
                await enableOnDevice();
              } catch (error) {
                setActionError((error as Error).message || "Не удалось включить уведомления");
              }
            }
          }}
        >
          <PhraseSettings value={state.data.settings} demo={state.demo} onChange={setPhraseSettings} />
        </Reminders>
      )}

      {state.status === "ready" && (
        <GlassCard aria-labelledby="profile-settings-title" className="space-y-4">
          <h2 id="profile-settings-title" className="type-section">
            Настройки профиля
          </h2>
          <dl className="divide-y divide-border/70">
            <EditableSetting
              label="Имя"
              value={state.data.me.name}
              hint="С фамилией или инициалом друзьям проще вас найти."
              onSave={setName}
            />
            <SettingRow
              label={state.data.me.contact && isTelegramContact(state.data.me.contact) ? "Telegram" : "E-mail"}
              value={state.data.me.contact ?? ""}
            />
            <EditableSetting label="Дата рождения" type="date" value={state.data.me.birthDate ?? ""} onSave={setBirthDate} />
          </dl>
          <Button variant="ghost" size="cta" className="text-primary" onClick={() => void signOut()}>
            Выйти из аккаунта
          </Button>
        </GlassCard>
      )}
    </ScreenLayout>
  );
}

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 py-2">
      <dt className="type-secondary text-muted-foreground">{label}</dt>
      <dd className="truncate type-secondary text-foreground">{value}</dd>
    </div>
  );
}

function PersonTypeCard({ typeId, name }: { typeId: string | null; name: string }) {
  const type = typeId ? getPersonType(typeId) : undefined;

  if (!type) return null;

  return (
    <GlassCard aria-label="Ваш психотип" className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-3">
          <p className="type-secondary text-primary">Ваш психотип</p>
          <h2 className="type-section">{type.name}</h2>
        </div>
        <CompanionAvatar name={name} typeId={type.id} bare className="-mt-1 -mr-1 size-24" />
      </div>
      <ul className="flex flex-wrap gap-2">
        {type.traits.map((trait) => (
          <li key={trait} className="rounded-full bg-secondary/70 px-3 py-1.5 type-secondary text-foreground">
            {typograph(trait)}
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

/** children – фраза дня. Утро и вечер тоже сохраняются на сервере. */
function Reminders({
  morning,
  evening,
  onChange,
  children,
}: {
  morning: boolean;
  evening: boolean;
  onChange?: (changes: { morningReminder?: boolean; eveningReminder?: boolean }) => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <GlassCard aria-labelledby="profile-reminders-title" className="space-y-2">
      <h2 id="profile-reminders-title" className="type-section">
        Напоминания
      </h2>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <Checkbox
          className={checkboxClass}
          aria-label="Утреннее напоминание"
          checked={morning}
          onCheckedChange={(checked) => void onChange?.({ morningReminder: checked === true })}
        />
        <span className="type-secondary text-foreground">{typograph("Утром – напоминание о практике дня")}</span>
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <Checkbox
          className={checkboxClass}
          aria-label="Вечернее напоминание"
          checked={evening}
          onCheckedChange={(checked) => void onChange?.({ eveningReminder: checked === true })}
        />
        <span className="type-secondary text-foreground">{typograph("Вечером – размышление или медитация")}</span>
      </label>
      {children}
    </GlassCard>
  );
}
