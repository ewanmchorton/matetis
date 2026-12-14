import assert from "node:assert/strict";
import sharp from "sharp";

// Слой без pointer-events может закрыть кнопку, сохранив возможность нажатия.
// Первый снимок делаем до вмешательства в стили и без автопрокрутки локатора.
async function checkPaint(control) {
  const page = control.page();
  const box = await control.boundingBox();
  assert.ok(box, `Элемент исчез перед снимком: ${control}`);
  const clip = {
    left: Math.max(0, Math.floor(box.x)),
    top: Math.max(0, Math.floor(box.y)),
    width: Math.floor(box.width) - 1,
    height: Math.floor(box.height) - 1,
  };
  const capture = async (style) => {
    const image = await page.screenshot({ scale: "css", style });
    return sharp(image).extract(clip).removeAlpha().raw().toBuffer();
  };
  const before = await capture();
  const handle = await control.elementHandle();
  await handle.evaluate(element => element.setAttribute("data-release-paint-check", ""));
  let hidden;
  try {
    hidden = await capture("[data-release-paint-check] { transition: none !important; visibility: hidden !important; }");
  } finally {
    await handle.evaluate(element => element.removeAttribute("data-release-paint-check"));
    await handle.dispose();
  }
  assert.equal(before.length, hidden.length, "Границы снимка изменились во время проверки");
  let changed = 0;
  for (let i = 0; i < before.length; i++) {
    if (Math.abs(before[i] - hidden[i]) > 12) changed++;
  }
  assert.ok(changed > before.length * 0.001, `На снимке не видно элемента: ${control} на ${page.url()}`);
}

// Для браузерных сценариев выпуска. До нажатия Playwright сам прокручивает
// страницу, поэтому положение постоянно доступных действий проверяем раньше.
export async function activate(control, { fixed = false } = {}) {
  await control.waitFor({ state: "visible" });
  if (!fixed) await control.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await checkVisibleControl(control);
  assert.ok(await control.isEnabled(), `Элемент недоступен: ${control}`);
  await control.tap();
}

async function checkVisibleControl(control) {
  const reachable = await control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? window.innerWidth);
    const bottom = top + (viewport?.height ?? window.innerHeight);
    // У выполненной практики кнопка не принимает касания. Проверяем перекрытие
    // в той же точке, не меняя disabled и возвращая стиль до снимка.
    const disabled = element.matches(":disabled");
    const previous = element.getAttribute("style");
    let target;
    try {
      if (disabled) element.style.setProperty("pointer-events", "auto", "important");
      target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    } finally {
      if (disabled) {
        if (previous === null) element.removeAttribute("style");
        else element.setAttribute("style", previous);
      }
    }
    return box.width > 0 && box.height > 0 && box.left >= left && box.top >= top
      && box.right <= right + 1 && box.bottom <= bottom + 1 && element.contains(target)
      && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  });
  assert.ok(reachable, `Элемент вне видимой области или перекрыт: ${control}`);
  await checkPaint(control);
}

// Передать страницу авторизованного тестового участника с hasTouch: true.
export async function checkMobileNavigation(page, programUrl) {
  await page.goto(programUrl);
  const navigator = page.getByRole("link", { name: /Навигатор дня/ });
  await navigator.waitFor();
  await page.locator('[aria-label="Загружается приложение"]').waitFor({ state: "hidden" });
  const nav = page.getByRole("navigation", { name: "Главное меню" });
  for (const name of ["Вместе", "Библиотека", "Профиль", "Программа"]) {
    const link = nav.getByRole("link", { name, exact: true });
    const url = new URL(await link.getAttribute("href"), programUrl);
    await activate(link, { fixed: true });
    await page.waitForURL(url.href);
    if (name === "Программа") await navigator.waitFor();
    else await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
  }

  const practiceLinks = page.locator('main a[href*="/practice/"]');
  const paths = await practiceLinks.evaluateAll((links) => [...new Set(links.map(a => a.getAttribute("href")))]);
  const readings = await page.getByRole("region", { name: "Осознание", exact: true })
    .getByRole("link").evaluateAll(links => links.map(a => a.getAttribute("href")));
  assert.ok(readings.length && paths.length > readings.length, "Нужны тестовые данные с чтением и обычной практикой");
  for (const href of paths) {
    const link = practiceLinks.and(page.locator(`[href=${JSON.stringify(href)}]`)).first();
    const title = (await link.innerText()).split("\n")[0].trim();
    await activate(link);
    await page.waitForURL(new URL(href, programUrl).href);
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    await activate(page.getByRole("button", { name: "Назад", exact: true }), { fixed: readings.includes(href) });
    await page.waitForURL(programUrl);
    await navigator.waitFor();
  }
  const repeats = await checkPracticeLayers(page);
  return { tabs: 4, practices: paths.length, repeats };
}

// Вызывать после подготовки программы. Работает и с локальными переходами без смены URL.
export async function checkPracticeLayers(page) {
  const links = page.locator('main a[href*="/practice/"]');
  const count = await links.count();
  assert.ok(count, "В тестовой программе нужны карточки практик");
  const back = page.getByRole("button", { name: "Назад", exact: true });
  const done = page.getByRole("button", { name: "Выполнено", exact: true });
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < count; i++) {
      const link = links.nth(i);
      const reading = await link.evaluate(el => Boolean(el.closest('section[aria-label="Осознание"]')));
      const title = (await link.innerText()).split("\n")[0].trim();
      // Отслеживаем кадры от реального касания до появления карточки.
      // Замер после waitFor пропускает промежуточный пустой экран.
      const trace = await link.evaluateHandle(link => {
        const errors = [];
        let frame;
        window.addEventListener("click", () => {
          const list = link.closest("[data-program-scroll]");
          const start = list?.scrollTop ?? window.scrollY;
          if (window.scrollY > 1) errors.push("Прокручена вся страница вместо списка");
          function inspect() {
            const backgrounds = [...document.querySelectorAll('[aria-hidden][style*="background-image"]')]
              .filter(node => node.getBoundingClientRect().height >= innerHeight / 2);
            if (backgrounds.length !== 1 && errors.length === 0) {
              errors.push({
                count: backgrounds.length,
                layers: backgrounds.map(node => ({
                  position: getComputedStyle(node).position,
                  parent: getComputedStyle(node.parentElement).position,
                  program: Boolean(node.closest("[data-program-scroll]")),
                  visible: node.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
                  rect: node.getBoundingClientRect().toJSON(),
                })),
              });
            }
            if (link.getClientRects().length && start > 100 && (list?.scrollTop ?? window.scrollY) < 10) {
              errors.push("Программа прокручена наверх до появления карточки");
            }
            frame = requestAnimationFrame(inspect);
          }
          frame = requestAnimationFrame(inspect);
        }, { capture: true, once: true });
        return () => {
          if (frame === undefined) errors.push("Нет события перехода");
          cancelAnimationFrame(frame);
          return errors;
        };
      });
      await link.tap();
      await page.getByRole("heading", { name: title, exact: true }).waitFor();
      await back.waitFor();
      if (!reading) await done.waitFor();
      const errors = await trace.evaluate(stop => new Promise(resolve => requestAnimationFrame(() => resolve(stop()))));
      await trace.dispose();
      assert.deepEqual(errors, [], title);
      const layers = page.locator('[aria-hidden][style*="background-image"]:visible');
      assert.equal(await layers.count(), 1, "Ожидается один фон экрана");
      const background = layers.first();
      const bounds = await background.boundingBox();
      assert.ok(bounds && Math.abs(bounds.y) <= 1, "Фон сдвинут при входе");
      assert.notEqual(await background.evaluate(el => getComputedStyle(el).position), "fixed",
        "Фон практики должен принадлежать карточке");
      await back.scrollIntoViewIfNeeded();
      const bottom = await background.boundingBox();
      assert.ok(bottom && Math.abs(bottom.y - bounds.y) <= 1, "Фон сдвинут при прокрутке");
      assert.ok(await back.isEnabled(), "Кнопка «Назад» недоступна");
      await checkVisibleControl(back);
      if (!reading) await checkVisibleControl(done);
      await back.tap();
      await links.first().waitFor();
    }
  }
  return count * 3;
}
