"use client";

import { appPath } from "@/shared/config/app-path";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bookmark, BookOpen, ChevronRight, Headphones, Video } from "lucide-react";

import { currentElementId, getElement, getElementGuide, type ElementId } from "@/entities/element";
import { formatLabel, readableBooks } from "@/entities/library/model/readable-books";
import { request, type RequestError } from "@/shared/api/request";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { routes } from "@/shared/config/routes";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";
import { typograph } from "@/shared/lib/typograph";
import { cn } from "@/shared/lib/utils";
import { youTubeThumbnailUrl } from "@/shared/lib/youtube";
import { VideoCover } from "@/shared/ui/video-cover";
import { VideoPlayMark } from "@/shared/ui/video-play-mark";
import { FullscreenVideo } from "@/shared/ui/fullscreen-video";
import { BackButton } from "@/shared/ui/back-button";
import { useTabState } from "@/shared/lib/tab-memory";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { ScreenLayout, backgroundSrc } from "@/widgets/screen-layout";
import { AudioPlayer } from "@/views/practice/ui/audio-player";

import { readMarks, type ReaderMark } from "./reader-marks";
import { writePlace } from "./reader-place";
import { ReaderScreen } from "./reader-screen";

export type LibraryPictures = { elementId: ElementId; main: { url: string } | null; element: { url: string } | null; practice: { url: string }[] };

type PracticeKind = "video" | "audio" | "text";
type PracticeRow = { id: string; title: string; kind: PracticeKind };

export type LibraryCatalog = {
  elements: {
    id: string;
    videoUrl: string | null;
    body: string;
    books: { id: string; title: string; author: string | null; coverUrl: string | null }[];
    films: { id: string; title: string; year: number | null; coverUrl: string | null }[];
  }[];
  practices: { id: string; title: string; kind: PracticeKind; imageUrl?: string; body: string; videoUrl: string | null; hasAudio: boolean; audioVersion?: string }[];
  books: { id: string; coverUrl: string | null }[];
};
const libraryPractices = [
  { id: "cushion", title: "Золотая подушечка", kind: "audio" as const },
  { id: "sphere", title: "Техника Золотого Шара", kind: "audio" as const },
  { id: "welcome", title: "Приветственное видео", kind: "video" as const },
];

const kindLabel = { audio: "Аудио", video: "Видео", text: "Текст" };

/** Фон экрана практики – фон текущей стихии. Сейчас идёт Вода, поэтому берём её экран. */
const practiceBackground = currentElementId === "water" ? "11_water" : "04_earth_04_practice";

/** Рекомендации внутри стихии: только обложки, читалка отсюда не открывается. */
const waterRecommendations = {
  books: [
    { title: "Дао дэ цзин", author: "Лао-цзы", imageSrc: null },
    { title: "Цигун для начинающих", author: "Мантак Чиа", imageSrc: null },
  ],
  films: [{ title: "Весна, лето, осень, зима… и снова весна", imageSrc: null }],
};

/** На заглавной видно столько строк. Остальные открываются отдельной страницей и листаются вниз. */
const homePreview = 3;

type View =
  | { name: "home" }
  | { name: "practices" }
  | { name: "books" }
  | { name: "bookmarks" }
  | { name: "practice"; id: string; back: "home" | "practices" }
  | { name: "reader"; id: string };

/** Абзацы и строки, которые начинаются с «•», – списком. */
function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-4">
      {text.split("\n\n").map((block) => {
        const lines = block.split("\n");
        if (lines.every((line) => line.startsWith("• "))) {
          return (
            <ul key={block} className="list-disc space-y-1 pl-5 type-body text-foreground">
              {lines.map((line) => (
                <li key={line}>{typograph(line.slice(2))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={block} className="type-body text-foreground">
            {typograph(block)}
          </p>
        );
      })}
    </div>
  );
}

function Cover({ title, note, imageSrc }: { title: string; note?: string; imageSrc?: string | null }) {
  return (
    <div className="space-y-2">
      <div className="relative flex aspect-[2/3] items-end overflow-hidden rounded-2xl bg-primary/10 p-3">
        {imageSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={appPath(imageSrc)} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="type-caption text-foreground">{typograph(title)}</span>
        )}
      </div>
      {imageSrc && (
        <TextGlow kind="text">
          <p className="type-caption text-foreground">{typograph(title)}</p>
        </TextGlow>
      )}
      {note && (
        <TextGlow kind="text">
          <p className="type-caption text-muted-foreground">{note}</p>
        </TextGlow>
      )}
    </div>
  );
}

/** Заголовок раздела прямо на картинке: мягкий светлый овал, чтобы строка читалась. */
function PictureHeading({ children }: { children: string }) {
  return (
    <TextGlow kind="section">
      <h2 className="type-section text-foreground">{children}</h2>
    </TextGlow>
  );
}

function RowIcon({ kind }: { kind: PracticeKind | "book" | "mark" }) {
  const Icon = kind === "audio" ? Headphones : kind === "video" ? Video : kind === "mark" ? Bookmark : BookOpen;
  return <Icon className="size-6 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />;
}

/** Строка списка на заглавной и на страницах «Все практики» и «Все книги». */
function LibraryRow({
  icon,
  title,
  meta,
  imageSrc,
  onClick,
}: {
  icon?: PracticeKind | "book" | "mark";
  title: string;
  meta?: string;
  imageSrc?: string | null;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left">
      {imageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={appPath(imageSrc)} alt="" className="size-10 shrink-0 rounded-md object-cover" />
      ) : (
        icon && <RowIcon kind={icon} />
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("block type-block", icon ? "text-foreground" : "text-primary")}>{typograph(title)}</span>
        {meta && <span className="block type-caption text-muted-foreground">{typograph(meta)}</span>}
      </span>
      <ChevronRight className={cn("size-5 shrink-0", icon ? "text-muted-foreground" : "text-primary")} aria-hidden />
    </button>
  );
}

function LibraryHome({
  elementId,
  imageSrc,
  videoUrl,
  onElement,
  onPractice,
  onAllPractices,
  onBook,
  onAllBooks,
  practices = libraryPractices,
  bookCovers = {},
}: {
  elementId: ElementId;
  imageSrc?: string;
  videoUrl?: string | null;
  onElement: () => void;
  onPractice: (title: string) => void;
  onAllPractices: () => void;
  onBook: (id: string) => void;
  onAllBooks: () => void;
  practices?: PracticeRow[];
  bookCovers?: Record<string, string>;
}) {
  const element = getElement(elementId);

  return (
    <ScreenLayout variant="page" background="11_water" imageSrc={imageSrc} title="Библиотека">
      <GlassCard className="p-5">
        <button type="button" className="block w-full text-left" onClick={onElement}>
          <span className="block type-section text-foreground">Стихия {element.genitive}</span>
          <span className="mt-2 block type-secondary text-muted-foreground">{element.period}</span>
          <span className="relative mt-4 block aspect-video overflow-hidden rounded-2xl">
            <VideoCover
              src={videoUrl ? youTubeThumbnailUrl(videoUrl) : null}
              fallback={imageSrc ? appPath(imageSrc) : backgroundSrc("11_water")}
              className="size-full object-cover"
            />
            <span className="absolute inset-0 grid place-items-center">
              <VideoPlayMark />
            </span>
          </span>
        </button>
      </GlassCard>

      <section className="space-y-3" aria-label="Практики">
        <PictureHeading>Практики</PictureHeading>
        <GlassCard className="divide-y divide-foreground/10 p-0">
          {practices.slice(0, homePreview).map((practice) => (
            <LibraryRow
              key={practice.id}
              icon={practice.kind}
              title={practice.title}
              meta={kindLabel[practice.kind]}
              onClick={() => onPractice(practice.id)}
            />
          ))}
          <LibraryRow title="Все практики" onClick={onAllPractices} />
        </GlassCard>
      </section>

      <section className="space-y-3" aria-label="Книги">
        <PictureHeading>Книги</PictureHeading>
        <GlassCard className="divide-y divide-foreground/10 p-0">
          {readableBooks.slice(0, homePreview).map((book) => (
            <LibraryRow
              key={book.id}
              icon="book"
              title={book.title}
              meta={`${book.author} – ${formatLabel[book.format]}`}
              imageSrc={bookCovers[book.id]}
              onClick={() => onBook(book.id)}
            />
          ))}
          <LibraryRow title="Все книги" onClick={onAllBooks} />
        </GlassCard>
      </section>
    </ScreenLayout>
  );
}

function ElementScreen({ elementId, imageSrc, onBack, page }: {
  elementId: ElementId;
  imageSrc?: string;
  onBack: () => void;
  page?: LibraryCatalog["elements"][number] | null;
}) {
  const router = useRouter();
  const element = getElement(elementId);
  const guide = isStaticPrototype ? getElementGuide(elementId) : null;
  const [error, setError] = useState<string | null>(null);

  async function markSeen() {
    setError(null);
    try {
      await request("/api/program/element-video", { method: "POST" });
      router.refresh();
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  const videoUrl = page?.videoUrl;
  const videoTitle = guide?.videoTitle ?? `Видео по стихии ${element.genitive}`;
  const body = page?.body ?? guide?.text;
  const demoRecommendations = isStaticPrototype && elementId === "water" ? waterRecommendations : null;
  const books = page?.books ?? demoRecommendations?.books ?? [];
  const films = page?.films ?? demoRecommendations?.films ?? [];

  return (
    <ScreenLayout
      variant="page"
      background="11_water"
      imageSrc={imageSrc}
      title={`Стихия ${element.genitive}`}
      subtitle={element.period}
      clearNav
      actions={<BackButton onClick={onBack} />}
    >
      {error && (
        <TextGlow kind="text">
          <p role="alert" className="type-secondary text-destructive">{error}</p>
        </TextGlow>
      )}
      {(videoUrl || isStaticPrototype) && (
        <GlassCard className="space-y-3">
          <p className="type-caption text-muted-foreground">Видео</p>
          <FullscreenVideo
            videoUrl={videoUrl}
            title={videoTitle}
            onEnded={isStaticPrototype ? undefined : () => void markSeen()}
          />
        </GlassCard>
      )}
      {body?.trim() && (
        <GlassCard>
          <Prose text={body} />
        </GlassCard>
      )}
      {books.length > 0 && (
        <section className="space-y-3" aria-label="Книги">
          <PictureHeading>Книги</PictureHeading>
          <ul className="grid grid-cols-2 gap-4">
            {books.map((book) => (
              <li key={book.title}>
                <Cover title={book.title} note={book.author ?? ""} imageSrc={"coverUrl" in book ? book.coverUrl : book.imageSrc} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {films.length > 0 && (
        <section className="space-y-3" aria-label="Фильмы">
          <PictureHeading>Фильмы</PictureHeading>
          <ul className="grid grid-cols-2 gap-4">
            {films.map((film) => (
              <li key={film.title}>
                <Cover title={film.title} imageSrc={"coverUrl" in film ? film.coverUrl : film.imageSrc} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </ScreenLayout>
  );
}

function PracticeScreen({
  title,
  body,
  kind,
  videoUrl,
  audioSrc,
  imageUrl,
  backgroundUrl,
  onBack,
}: {
  title: string;
  body?: string;
  kind: PracticeKind;
  videoUrl?: string | null;
  audioSrc?: string;
  imageUrl?: string;
  backgroundUrl?: string;
  onBack: () => void;
}) {
  return (
    <ScreenLayout
      variant="page"
      background={practiceBackground}
      imageSrc={backgroundUrl}
      beforeTitle={
        <TextGlow kind="text">
          <p className="type-caption text-muted-foreground">{kindLabel[kind]}</p>
        </TextGlow>
      }
      title={title}
      clearNav
      actions={<BackButton onClick={onBack} />}
    >
      {kind === "video" ? (
        <GlassCard className="bg-background/80">
          <FullscreenVideo videoUrl={videoUrl} title={title} />
        </GlassCard>
      ) : kind === "audio" ? (
        audioSrc ? <AudioPlayer key={audioSrc} src={audioSrc} /> : isStaticPrototype ? <AudioPlayer durationSeconds={5 * 60} /> : (
          <GlassCard><p className="type-body text-muted-foreground">Запись пока не добавлена.</p></GlassCard>
        )
      ) : imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- файл доступен с cookie ученика
        <img src={appPath(imageUrl)} alt="" className="w-full rounded-2xl" />
      ) : null}
      <GlassCard className="bg-background/80">
        <p className="type-body whitespace-pre-line text-foreground">{body ? typograph(body) : "Текст практики появится, когда его добавят."}</p>
      </GlassCard>
    </ScreenLayout>
  );
}

function PracticeList({
  practices = libraryPractices,
  onBack,
  onOpen,
}: {
  practices?: PracticeRow[];
  onBack: () => void;
  onOpen: (title: string) => void;
}) {
  return (
    <ScreenLayout
      variant="page"
      background={practiceBackground}
      title="Практики"
      clearNav
      actions={<BackButton onClick={onBack} />}
    >
      <GlassCard className="divide-y divide-foreground/10 p-0">
        {practices.map((practice) => (
          <LibraryRow
            key={practice.id}
            icon={practice.kind}
            title={practice.title}
            meta={kindLabel[practice.kind]}
            onClick={() => onOpen(practice.id)}
          />
        ))}
      </GlassCard>
    </ScreenLayout>
  );
}

function savedMarks() {
  return readableBooks.flatMap((book) =>
    [...readMarks(book.id)].reverse().map((mark) => ({ book, mark })),
  );
}

function markLabel(format: (typeof readableBooks)[number]["format"], mark: ReaderMark) {
  const name = format === "epub" || format === "fb2" ? "Лист" : "Страница";
  return `${name} ${mark.page}`;
}

function BookList({
  onBack,
  onOpen,
  onBookmarks,
  bookCovers = {},
}: {
  onBack: () => void;
  onOpen: (id: string) => void;
  onBookmarks: () => void;
  bookCovers?: Record<string, string>;
}) {
  return (
    <ScreenLayout
      variant="page"
      background="11_books"
      title="Книги"
      clearNav
      headerAction={
        <button
          type="button"
          aria-label="Закладки"
          onClick={onBookmarks}
          className="grid size-11 shrink-0 place-items-center rounded-full text-primary"
        >
          <Bookmark className="size-6" strokeWidth={1.75} aria-hidden />
        </button>
      }
      actions={<BackButton onClick={onBack} />}
    >
      <GlassCard className="divide-y divide-foreground/10 p-0">
        {readableBooks.map((book) => (
          <LibraryRow
            key={book.id}
            icon="book"
            title={book.title}
            meta={`${book.author} – ${formatLabel[book.format]}`}
            imageSrc={bookCovers[book.id]}
            onClick={() => onOpen(book.id)}
          />
        ))}
      </GlassCard>
    </ScreenLayout>
  );
}

function BookmarkScreen({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string, mark: ReaderMark) => void }) {
  const [marks, setMarks] = useState<ReturnType<typeof savedMarks>>([]);

  useEffect(() => {
    // Закладки лежат в браузере, на сервере их нет.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMarks(savedMarks());
  }, []);

  return (
    <ScreenLayout
      variant="page"
      background="11_books"
      title="Закладки"
      clearNav
      actions={<BackButton onClick={onBack} />}
    >
      {marks.length === 0 ? (
        <GlassCard>
          <p className="type-body text-foreground">Закладок пока нет. Поставьте закладку в книге, и она появится здесь.</p>
        </GlassCard>
      ) : (
        <GlassCard className="divide-y divide-foreground/10 p-0">
          {marks.map(({ book, mark }) => (
            <LibraryRow
              key={`${book.id}-${mark.slice}-${mark.page}`}
              icon="mark"
              title={book.title}
              meta={markLabel(book.format, mark)}
              onClick={() => onOpen(book.id, mark)}
            />
          ))}
        </GlassCard>
      )}
    </ScreenLayout>
  );
}

/** Заглавная – список. Читалка открывается из раздела «Книги». */
type LibraryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; pictures: LibraryPictures | null; catalog: LibraryCatalog | null };

const demoLibrary = { status: "ready", pictures: null, catalog: null } as const;

export function LibraryPage({ elementFrom }: { elementFrom?: "program" | "library" }) {
  const [state, setState] = useTabState<LibraryState>("library", isStaticPrototype ? demoLibrary : { status: "loading" });

  useContentRefresh(async (signal) => {
    try {
      const [pictures, catalog] = await Promise.all([
        request<LibraryPictures>("/api/element-images", { signal }),
        request<LibraryCatalog>("/api/library/catalog", { signal }),
      ]);
      if (!signal.aborted) setState({ status: "ready", pictures, catalog });
    } catch (error) {
      if (signal.aborted) return;
      const { status, message } = error as RequestError;
      setState((current) => {
        if (isDevelopment && status === 401) return demoLibrary;
        if (current.status === "ready" && status !== 401 && status !== 403) return current;
        return { status: "error", message };
      });
    }
  }, "library");

  if (state.status !== "ready") {
    return (
      <ScreenLayout variant="page" title={elementFrom ? "Стихия" : "Библиотека"}>
        {state.status === "loading" ? (
          <GlassCard aria-hidden className="h-72 animate-pulse" />
        ) : (
          <GlassCard><p role="alert" className="type-secondary text-destructive">{typograph(state.message)}</p></GlassCard>
        )}
      </ScreenLayout>
    );
  }
  return <LibraryContent pictures={state.pictures} catalog={state.catalog} elementFrom={elementFrom} />;
}

export function LibraryContent({ pictures, catalog, elementFrom }: {
  pictures: LibraryPictures | null;
  catalog: LibraryCatalog | null;
  elementFrom?: "program" | "library";
}) {
  const router = useRouter();
  const [view, setView] = useState<View>({ name: "home" });
  const practices = catalog?.practices ?? libraryPractices.map((practice) => ({
    ...practice, body: "", videoUrl: null, imageUrl: undefined, hasAudio: false, audioVersion: undefined,
  }));
  const elementId = pictures?.elementId ?? currentElementId;
  const elementPage = catalog?.elements.find((item) => item.id === elementId) ?? null;
  const elementBackground = pictures?.element?.url ?? pictures?.main?.url;
  const bookCovers = Object.fromEntries(
    (catalog?.books ?? []).flatMap((book) => (book.coverUrl ? [[book.id, book.coverUrl] as const] : [])),
  );

  if (view.name === "reader") {
    const book = readableBooks.find((item) => item.id === view.id);
    if (!book) return null;
    return <ReaderScreen book={book} onBack={() => setView({ name: "books" })} />;
  }
  if (elementFrom) {
    return (
      <ElementScreen
        elementId={elementId}
        imageSrc={elementBackground}
        page={elementPage}
        onBack={() => router.push(elementFrom === "program" ? routes.program : routes.library)}
      />
    );
  }
  if (view.name === "practices") {
    return (
      <PracticeList
        practices={practices}
        onBack={() => setView({ name: "home" })}
        onOpen={(id) => setView({ name: "practice", id, back: "practices" })}
      />
    );
  }
  if (view.name === "books") {
    return (
      <BookList
        onBack={() => setView({ name: "home" })}
        onOpen={(id) => setView({ name: "reader", id })}
        onBookmarks={() => setView({ name: "bookmarks" })}
        bookCovers={bookCovers}
      />
    );
  }
  if (view.name === "bookmarks") {
    return (
      <BookmarkScreen
        onBack={() => setView({ name: "books" })}
        onOpen={(id, mark) => {
          writePlace(id, mark);
          setView({ name: "reader", id });
        }}
      />
    );
  }
  if (view.name === "practice") {
    const back = view.back;
    const position = practices.findIndex((item) => item.id === view.id);
    const practice = practices[position];
    const backgrounds = pictures?.practice ?? [];
    if (!practice) return (
      <ScreenLayout variant="page" title="Практика недоступна" clearNav
        actions={<BackButton onClick={() => setView(back === "practices" ? { name: "practices" } : { name: "home" })} />}
      />
    );
    return (
      <PracticeScreen
        title={practice.title}
        body={practice.body}
        kind={practice.kind}
        videoUrl={practice.videoUrl}
        audioSrc={practice.hasAudio ? appPath(`/api/library/practice-audio/${encodeURIComponent(practice.id)}${practice.audioVersion ? `?v=${encodeURIComponent(practice.audioVersion)}` : ""}`) : undefined}
        imageUrl={practice.imageUrl}
        backgroundUrl={backgrounds.length ? backgrounds[position % backgrounds.length].url : undefined}
        onBack={() => setView(back === "practices" ? { name: "practices" } : { name: "home" })}
      />
    );
  }

  return (
    <LibraryHome
      elementId={elementId}
      imageSrc={elementBackground}
      videoUrl={elementPage?.videoUrl}
      onElement={() => router.push(routes.libraryElement)}
      onPractice={(id) => setView({ name: "practice", id, back: "home" })}
      onAllPractices={() => setView({ name: "practices" })}
      onBook={(id) => setView({ name: "reader", id })}
      onAllBooks={() => setView({ name: "books" })}
      practices={practices}
      bookCovers={bookCovers}
    />
  );
}
