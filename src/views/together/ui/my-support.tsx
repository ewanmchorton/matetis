import type { FeedKind, ReceivedSupport } from "@/entities/together/server";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";

const eventNames: Record<FeedKind, string> = {
  first_practice: "Первая практика",
  comeback: "Возвращение к практике",
  joint_completed: "Завершение совместной практики",
};

export function MySupport({ entries }: { entries: ReceivedSupport[] }) {
  if (entries.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="my-support-title">
      <TextGlow kind="title">
        <h2 id="my-support-title" className="type-section">Вас поддержали</h2>
      </TextGlow>
      <GlassCard>
        <ul className="space-y-3">
          {entries.map((entry) => (
            <li key={`${entry.eventId}:${entry.supporterId}`}>
              <p className="type-body font-semibold">{entry.supporterName}</p>
              <p className="type-caption text-muted-foreground">{eventNames[entry.kind]}</p>
            </li>
          ))}
        </ul>
      </GlassCard>
    </section>
  );
}
