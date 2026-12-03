import { prefetchJournal } from "./api/journal-api";
import { prefetchProfile as prefetchProfileData } from "./api/profile-api";

/** Открыли вкладку «Профиль»: данные, заметки и фон начинают качаться, пока проверяется доступ. */
export function prefetchProfile() {
  prefetchProfileData();
  prefetchJournal();
}

export { ProfilePage } from "./ui/profile-page";
