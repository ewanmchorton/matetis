"use client";

import { useEffect, useEffectEvent, useRef } from "react";

type YouTubeApi = {
  Player: new (
    frame: HTMLIFrameElement,
    options: { events: {
      onReady: (event: { target: { getPlayerState: () => number } }) => void;
      onStateChange: (event: { data: number }) => void;
      onError: () => void;
    } },
  ) => { destroy: () => void };
};

type PlayerWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let apiRequest: Promise<YouTubeApi> | undefined;

function loadPlayerApi() {
  const page: PlayerWindow = window;
  if (page.YT?.Player) return Promise.resolve(page.YT);

  apiRequest ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previousReady = page.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(fail, 15000);

    function cleanup() {
      window.clearTimeout(timeout);
      page.onYouTubeIframeAPIReady = previousReady;
    }

    function fail() {
      cleanup();
      script.remove();
      apiRequest = undefined;
      reject(new Error("Плеер недоступен"));
    }

    page.onYouTubeIframeAPIReady = () => {
      const api = page.YT;
      if (!api?.Player) return fail();
      cleanup();
      resolve(api);
      previousReady?.();
    };
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });

  return apiRequest;
}

export function YouTubePlayer({
  embed,
  title,
  onStarted,
  onEnded,
  onError,
  className,
}: {
  embed: string;
  title: string;
  onStarted?: () => void;
  onEnded: () => void;
  onError: () => void;
  className?: string;
}) {
  const playerHost = useRef<HTMLDivElement>(null);
  const started = useEffectEvent(() => onStarted?.());
  const ended = useEffectEvent(onEnded);
  const failed = useEffectEvent(onError);

  useEffect(() => {
    const host = playerHost.current;
    if (!host) return;

    const url = new URL(embed);
    url.search = new URLSearchParams({
      autoplay: "1",
      enablejsapi: "1",
      fs: "0",
      origin: window.location.origin,
      playsinline: "1",
      rel: "0",
    }).toString();

    const frame = document.createElement("iframe");
    frame.src = url.href;
    frame.title = title;
    frame.allow = "autoplay; encrypted-media";
    frame.className = "h-full w-full border-0";
    host.append(frame);

    let active = true;
    let player: InstanceType<YouTubeApi["Player"]> | undefined;
    void loadPlayerApi()
      .then((api) => {
        if (!active) return;
        player = new api.Player(frame, {
          events: {
            onReady: ({ target }) => {
              if (active && target.getPlayerState() === 1) started();
            },
            onStateChange: ({ data }) => {
              if (active && data === 1) started();
              if (active && data === 0) ended();
            },
            onError: () => {
              if (active) failed();
            },
          },
        });
      })
      .catch(() => {
        if (active) failed();
      });

    return () => {
      active = false;
      player?.destroy();
      frame.remove();
    };
  }, [embed, title]);

  return <div ref={playerHost} className={className} />;
}
