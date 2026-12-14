import { appPath } from "@/shared/config/app-path";
import { toDateKey } from "./date";

const prefix = "matetis:member:v1:";
export const snapshotOwnerKey = prefix + "owner";
const sections = ["program", "companion", "together", "library", "profile", "journal"];
export const programSnapshotCookie = "matetis_program_saved";

function hint(present: boolean) {
  document.cookie = `${programSnapshotCookie}=${present ? "1" : ""}; Path=${appPath("/program")}; Max-Age=${present ? 2592000 : 0}; SameSite=Lax`;
}

export function clearMemberSnapshots(reason: "logout" | "expired" = "logout") {
  clearSnapshots(reason === "expired" ? "keep-pending" : "discard-pending");
}

function clearSnapshots(mode: "keep-pending" | "discard-pending", returningOwner?: string) {
  try {
    const owner = localStorage.getItem(snapshotOwnerKey);
    localStorage.removeItem(snapshotOwnerKey);
    if (owner && typeof caches !== "undefined") void caches.delete("matetis-audio-v1-" + owner).catch(() => undefined);
    if (typeof caches !== "undefined") void caches.delete("matetis-season-v1").catch(() => undefined);
    localStorage.removeItem("matetis-screen-background:profile");
    localStorage.removeItem("matetis-screen-background:together");
    localStorage.removeItem(accessKey);
    localStorage.removeItem(prefix + "week");
    localStorage.removeItem(prefix + "visits");
    // При 401 удаляем доступ и материалы сразу. После входа оставляем только очередь того же участника.
    if (mode === "discard-pending") {
      const pending = prefix + "pending:";
      const keep = returningOwner ? pending + encodeURIComponent(returningOwner) + ":" : null;
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(pending) && !(keep && key.startsWith(keep))) localStorage.removeItem(key);
      }
    }
    for (const section of sections) localStorage.removeItem(prefix + section);
    hint(false);
  } catch { /* Хранилище может быть отключено. */ }
}

export function openMemberSnapshots(owner: string) {
  try {
    if (localStorage.getItem(snapshotOwnerKey) === owner) return;
    clearSnapshots("discard-pending", owner);
    localStorage.setItem(snapshotOwnerKey, owner);
  } catch { /* Разделы продолжают работать через сеть. */ }
}

export function currentProgram(value: unknown, owner: string, now = new Date()) {
  const snapshot = value as { program?: { today?: string; userId?: string; timeZone?: string } } | undefined;
  const program = snapshot?.program;
  return program?.userId === owner && program.today === toDateKey(now)
    && program.timeZone === Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function readSnapshot<T>(owner: string, section: string): T | undefined {
  try {
    if (!sections.includes(section) || localStorage.getItem(snapshotOwnerKey) !== owner) return;
    const raw = localStorage.getItem(prefix + section);
    if (!raw) return;
    const entry = JSON.parse(raw);
    if (entry.owner !== owner || entry.value?.status !== "ready") return;
    if (section === "program" && !currentProgram(entry.value, owner)) return;
    return entry.value;
  } catch { /* Повреждённую копию заменит ответ сервера. */ }
}

export function writeSnapshot(owner: string, section: string, value: { status: string }) {
  try {
    if (!sections.includes(section) || localStorage.getItem(snapshotOwnerKey) !== owner) return;
    if (value.status !== "ready" || ("demo" in value && value.demo)) {
      localStorage.removeItem(prefix + section);
      if (section === "program") hint(false);
      return;
    }
    if (section === "program" && !currentProgram(value, owner)) return;
    const key = prefix + section;
    const raw = JSON.stringify({ owner, value });
    if (localStorage.getItem(key) !== raw) localStorage.setItem(key, raw);
    if (section === "program") hint(true);
  } catch { /* Если места мало, используем данные в памяти. */ }
}

const accessKey = prefix + "access";

/** Локальный срок для чтения сохранённых данных. Сервер проверяет права независимо. */
export function confirmOfflineAccess(owner: string, until: string | null, now = Date.now()) {
  try {
    if (localStorage.getItem(snapshotOwnerKey) !== owner) return;
    const expires = until ? Date.parse(until) : NaN;
    localStorage.removeItem(accessKey);
    if (expires > now) localStorage.setItem(accessKey, JSON.stringify({ owner, checked: now, expires }));
  } catch { /* Без хранилища доступ остаётся только через сервер. */ }
}

export function offlineMember(now = Date.now()): { owner: string; expires: number } | undefined {
  try {
    const owner = localStorage.getItem(snapshotOwnerKey);
    const raw = localStorage.getItem(accessKey);
    if (!owner || !raw) return;
    const entry = JSON.parse(raw);
    if (entry.owner === owner && Number.isFinite(entry.checked) && Number.isFinite(entry.expires)
      && entry.checked <= now && now < entry.expires) return { owner, expires: entry.expires };
  } catch { /* Повреждённые данные не открываем. */ }
}
