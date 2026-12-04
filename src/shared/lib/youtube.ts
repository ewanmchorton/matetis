// Ссылки на видео YouTube: из обычной ссылки – ссылка для встраивания на страницу.

function videoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = parsed.pathname.slice(1).split("/")[0];
    if (host === "youtube.com" || host === "m.youtube.com") {
      id = parsed.searchParams.get("v") ?? parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
    }
    return id && /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function youTubeEmbedUrl(url: string): string | null {
  const id = videoId(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export function youTubeThumbnailUrl(url: string): string | null {
  const id = videoId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
