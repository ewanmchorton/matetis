import { request } from "@/shared/api/request";
import { appPath } from "@/shared/config/app-path";
import { bundledBackgroundPath, screenBackgrounds, type ScreenBackgroundUrls } from "@/shared/config/screen-backgrounds";
import { companionImageSrc } from "@/entities/companion";
import type { Together } from "@/entities/together/server";
import type { ProfileData } from "@/views/profile/model/types";
import type { JournalNote } from "@/views/profile/model/journal";
import type { LibraryCatalog, LibraryPictures } from "@/views/library/ui/library-page";

export type Destination = "library" | "together" | "profile";
type Memory = {
  read: <T>(key: string) => T | undefined;
  save: (key: string, value: unknown) => void;
};

/** Только выбранная вкладка. До её первого кадра остаётся виден исходный экран. */
export async function prepareTab(tab: Destination, memory: Memory, signal: AbortSignal) {
  async function ready<T>(key: string, load: () => Promise<T>): Promise<T> {
    const saved = memory.read<T>(key);
    const value = saved ?? await load();
    signal.throwIfAborted();
    memory.save(key, value);
    return value;
  }

  async function picture(path: string) {
    const image = new Image();
    image.src = appPath(path);
    await image.decode();
  }

  if (tab === "library") {
    const library = await ready("library", async () => {
      const [pictures, catalog] = await Promise.all([
        request<LibraryPictures>("/api/element-images", { signal }),
        request<LibraryCatalog>("/api/library/catalog", { signal }),
      ]);
      return { status: "ready", pictures, catalog };
    });
    await picture(library.pictures?.element?.url ?? library.pictures?.main?.url ?? bundledBackgroundPath("11_water"));
    return;
  }

  async function prepareBackground(slot: "profile" | "together") {
    const background = await ready(`matetis-screen-background:${slot}`, async () => {
      const urls = await request<ScreenBackgroundUrls>("/api/screen-backgrounds", { signal });
      return { status: "ready", image: urls[slot] };
    });
    await picture(background.image ?? screenBackgrounds[slot].bundled);
  }

  if (tab === "together") {
    await Promise.all([
      prepareBackground(tab),
      ready("together", async () => ({ status: "ready", demo: false, data: await request<Together>("/api/together", { signal }) })),
    ]);
    return;
  }

  await Promise.all([
    prepareBackground(tab),
    ready("profile", async () => ({ status: "ready", demo: false, data: await request<ProfileData>("/api/profile", { signal }) }))
      .then(profile => picture(companionImageSrc(profile.data.me.companionStage))),
    ready("journal", async () => ({ status: "ready", ...(await request<{ notes: JournalNote[] }>("/api/profile/journal", { signal })) })),
  ]);
}
