import assert from "node:assert/strict";

// Запускать в чистом контексте Playwright с тестовым участником и hasTouch.
// Задерживаем ответ спутника до касания, а ответ карточки – до проверки кадров.
export async function checkCompanionTransition(page, programUrl) {
  const url = new URL(programUrl);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname), "Только локальный стенд");
  const companion = new URL("./api/program/companion", url).href;
  const practice = new URL("./practice/", url).href + "**";
  const clicked = Promise.withResolvers();
  const release = Promise.withResolvers();
  const received = Promise.withResolvers();
  let requests = 0;
  const reply = async route => {
    requests++;
    await clicked.promise;
    await route.fulfill({ json: { stage: 1, screen: { kind: "intro" } } });
    received.resolve();
  };
  const hold = async route => {
    await release.promise;
    await route.continue();
  };
  await page.route(companion, reply);
  await page.route(practice, hold);
  try {
    const requested = page.waitForRequest(companion, { timeout: 15000 });
    await page.goto(programUrl, { waitUntil: "domcontentloaded" });
    await requested;
    const link = page.locator('main a[href*="/practice/"]').first();
    await link.waitFor();
    await page.locator('[aria-label="Загружается приложение"]').waitFor({ state: "hidden" });
    const trace = await link.evaluateHandle(link => {
      const bad = [];
      let id;
      link.addEventListener("click", () => {
        function frame() {
          const layers = [...document.querySelectorAll('[aria-hidden][style*="background-image"]')]
            .filter(el => el.getBoundingClientRect().height >= innerHeight / 2);
          if (layers.length !== 1 || document.querySelector('[role="dialog"][aria-modal="true"]')) {
            bad.push(layers.map(el => el.closest('[role="dialog"]')?.getAttribute("aria-label") ?? "фон"));
          }
          id = requestAnimationFrame(frame);
        }
        frame();
      }, { once: true });
      return () => { cancelAnimationFrame(id); return { started: id !== undefined, bad }; };
    });
    await link.tap({ timeout: 8000 });
    clicked.resolve();
    await received.promise;
    await page.evaluate(() => new Promise(resolve => {
      let frames = 10;
      function next() { if (--frames) requestAnimationFrame(next); else resolve(); }
      requestAnimationFrame(next);
    }));
    assert.ok(await link.isVisible(), "Не удалось задержать открытие практики");
    release.resolve();
    const back = page.getByRole("button", { name: "Назад", exact: true });
    await back.waitFor();
    const result = await trace.evaluate(stop => stop());
    await trace.dispose();
    assert.ok(result.started);
    assert.deepEqual(result.bad, [], "Спутник появился во время перехода");
    await back.tap();
    await page.getByRole("dialog", { name: /Знакомьтесь/ }).waitFor();
    assert.equal(requests, 1, "Повторный запрос спутника в тот же день");
  } finally {
    clicked.resolve();
    release.resolve();
    await page.unroute(companion, reply);
    await page.unroute(practice, hold);
  }
}
