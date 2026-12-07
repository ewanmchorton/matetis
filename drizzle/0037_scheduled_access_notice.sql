ALTER TABLE "access_period" ADD COLUMN "notify_after" timestamp with time zone;
--> statement-breakpoint
-- Ранее выбранные будущие даты начинались в полночь по Минску.
-- Автоматические продления встык к предыдущему периоду не требуют оповещения.
UPDATE access_period AS p SET notify_after = p.starts_at
WHERE p.starts_at > now() AND p.ends_at > p.starts_at
  AND (p.starts_at AT TIME ZONE 'Europe/Minsk')::time = time '00:00'
  AND NOT EXISTS (SELECT FROM access_period AS prev WHERE prev.contact = p.contact
    AND prev.starts_at < p.starts_at AND prev.ends_at = p.starts_at);
