type ContentListener = () => void;

// Обе части сайта обслуживает один процесс Next.js. Разные обработчики маршрутов
// могут быть собраны в отдельные модули, поэтому список подписчиков общий для процесса.
const server = globalThis as typeof globalThis & { matetisContentListeners?: Set<ContentListener> };
const listeners = (server.matetisContentListeners ??= new Set());

export function publishContentChange() {
  for (const listener of listeners) listener();
}

export function contentEventStream(signal: AbortSignal) {
  const encoder = new TextEncoder();
  const ready = encoder.encode("event: ready\ndata: 1\n\n");
  const change = encoder.encode("event: change\ndata: 1\n\n");
  let unsubscribe: (() => void) | undefined;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      function stop() {
        listeners.delete(send);
        signal.removeEventListener("abort", abort);
      }
      function abort() {
        stop();
        controller.close();
      }
      function send() {
        // Медленному клиенту достаточно одного непрочитанного сигнала.
        if ((controller.desiredSize ?? 0) > 0) controller.enqueue(change);
      }
      unsubscribe = stop;
      if (signal.aborted) {
        controller.close();
        return;
      }
      listeners.add(send);
      signal.addEventListener("abort", abort, { once: true });
      controller.enqueue(ready);
    },
    cancel() {
      unsubscribe?.();
    },
  });
}
