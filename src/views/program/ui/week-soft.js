const memory = new Set();
const PREFIX = 'matetis:week-soft:v1:';
const DURATION_MS = 2900;

function keyFor(userId, weekId) {
  if (typeof userId !== 'string' || !userId.trim() || typeof weekId !== 'string' || !weekId.trim()) {
    throw new TypeError('userId and weekId must be nonempty stable strings.');
  }
  return PREFIX + JSON.stringify([userId, weekId]);
}
function isSeen(key) {
  if (memory.has(key)) return true;
  try { return globalThis.localStorage.getItem(key) === '1'; } catch { return false; }
}
function remember(key) {
  memory.add(key);
  try { globalThis.localStorage.setItem(key, '1'); } catch { /* Session-only fallback. */ }
}
async function claim(key, eligible) {
  const attempt = function () {
    if (!eligible()) return 'stale';
    if (isSeen(key)) return 'already-seen';
    // Record before playback: rerenders and duplicate events cannot restart it.
    remember(key);
    return 'claimed';
  };
  if (globalThis.navigator && globalThis.navigator.locks && globalThis.navigator.locks.request) {
    try { return await globalThis.navigator.locks.request(key, attempt); }
    catch { return attempt(); }
  }
  return attempt();
}

export function createWeekEffect(options) {
  const { host, card } = options;
  const circles = Array.from(options.circles || []);
  if (!host || !card || card.parentElement !== host || circles.length !== 7 ||
      new Set(circles).size !== 7 || circles.some(el => !card.contains(el))) {
    throw new TypeError('Supply a direct parent host, its card, and seven distinct circle elements in Monday–Sunday order.');
  }
  if (globalThis.getComputedStyle(host).position === 'static') {
    throw new TypeError('The host must be positioned (for example class="matetis-week-host").');
  }
  const doc = card.ownerDocument;
  function element(name, parent) {
    const el = doc.createElement('span');
    el.className = 'matetis-week-fx' + name;
    parent.appendChild(el);
    return el;
  }
  const layer = element('', host);
  layer.setAttribute('aria-hidden', 'true');
  const clip = element('__clip', layer);
  const shines = circles.map((_, i) => {
    const el = element('__shine', clip);
    el.style.setProperty('--matetis-index', String(i));
    return el;
  });
  element('__wave', clip);
  const frame = element('__frame', layer);
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  let previous = null;
  let destroyed = false;
  let playing = false;
  let timer = null;
  let raf = null;

  function syncGeometry() {
    const h = host.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    if (!h.width || !h.height || !c.width || !c.height) return false;
    const cs = globalThis.getComputedStyle(card);
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse' || cs.opacity === '0') return false;
    // Batch layout reads before writes to avoid a reflow for every circle.
    const circleGeometry = circles.map(circle => ({
      rect: circle.getBoundingClientRect(),
      radius: globalThis.getComputedStyle(circle).borderRadius
    }));
    // Supports ordinary layout and positive axis-aligned ancestor scaling.
    const sx = h.width / host.offsetWidth;
    const sy = h.height / host.offsetHeight;
    layer.style.left = ((c.left - h.left) / sx - host.clientLeft + host.scrollLeft) + 'px';
    layer.style.top = ((c.top - h.top) / sy - host.clientTop + host.scrollTop) + 'px';
    layer.style.width = c.width / sx + 'px';
    layer.style.height = c.height / sy + 'px';
    layer.style.borderRadius = cs.borderRadius;
    frame.style.borderWidth = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(' ');
    circleGeometry.forEach(({ rect: r, radius }, i) => {
      const style = shines[i].style;
      style.left = (r.left - c.left) / sx + 'px';
      style.top = (r.top - c.top) / sy + 'px';
      style.width = r.width / sx + 'px';
      style.height = r.height / sy + 'px';
      style.borderRadius = radius;
    });
    return true;
  }
  function stop() {
    globalThis.clearTimeout(timer);
    if (raf !== null) globalThis.cancelAnimationFrame(raf);
    timer = raf = null;
    playing = false;
    layer.classList.remove('is-playing');
  }
  function track() {
    if (!playing) return;
    // Read layout only for the 2.9 seconds the effect is visible.
    if (!syncGeometry() || !card.isConnected) { stop(); return; }
    raf = globalThis.requestAnimationFrame(track);
  }
  function play() {
    if (destroyed) return 'destroyed';
    if (motion.matches) return 'reduced-motion';
    if (playing) return 'busy';
    if (doc.hidden || !card.isConnected || !syncGeometry()) return 'hidden';
    playing = true;
    layer.classList.add('is-playing');
    raf = globalThis.requestAnimationFrame(track);
    // animationend is primary; timeout also clears if CSS is missing/overridden.
    timer = globalThis.setTimeout(stop, DURATION_MS + 150);
    return 'played';
  }
  function onAnimationEnd(event) {
    if (event.target === frame && event.animationName === 'matetis-soft-frame') stop();
  }
  function onVisibility() { if (doc.hidden) stop(); }
  function onMotion() { if (motion.matches) stop(); }
  frame.addEventListener('animationend', onAnimationEnd);
  doc.addEventListener('visibilitychange', onVisibility);
  motion.addEventListener('change', onMotion);

  return Object.freeze({
    async update({ userId, weekId, completed }) {
      if (destroyed) return 'destroyed';
      if (!Number.isInteger(completed) || completed < 0 || completed > 7) {
        throw new TypeError('completed must be an integer from 0 to 7. Do not pass unloaded data as zero.');
      }
      const key = keyFor(userId, weekId);
      const before = previous;
      previous = { key, completed };
      if (!before || before.key !== key) {
        stop();
        // A first loaded 7/7 is a baseline, never a completion event.
        if (completed === 7) remember(key);
        return 'baseline';
      }
      if (completed !== 7) stop();
      if (before.completed >= 7 || completed !== 7) return 'no-transition';
      const result = await claim(key, () => !destroyed && previous.key === key && previous.completed === 7);
      if (result !== 'claimed') return result;
      return play();
    },
    // Demo only. Do not connect this method to application progress.
    replayPreview() {
      if (destroyed) return 'destroyed';
      stop();
      void layer.offsetWidth;
      return play();
    },
    destroy() {
      if (destroyed) return;
      stop();
      destroyed = true;
      frame.removeEventListener('animationend', onAnimationEnd);
      doc.removeEventListener('visibilitychange', onVisibility);
      motion.removeEventListener('change', onMotion);
      layer.remove();
    }
  });
}
