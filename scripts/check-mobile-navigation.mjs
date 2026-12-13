import assert from "node:assert/strict";

// Для браузерных сценариев выпуска. До нажатия Playwright сам прокручивает
// страницу, поэтому положение постоянно доступных действий проверяем раньше.
export async function activate(control, { fixed = false } = {}) {
  await control.waitFor({ state: "visible" });
  if (!fixed) await control.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  const reachable = await control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? window.innerWidth);
    const bottom = top + (viewport?.height ?? window.innerHeight);
    const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return box.width > 0 && box.height > 0 && box.left >= left && box.top >= top
      && box.right <= right + 1 && box.bottom <= bottom + 1 && element.contains(target)
      && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  });
  assert.ok(reachable, `Элемент вне видимой области или перекрыт: ${control}`);
  assert.ok(await control.isEnabled(), `Элемент недоступен: ${control}`);
  await control.tap();
}

// Передать страницу авторизованного тестового участника с hasTouch: true.
export async function checkMobileNavigation(page, programUrl) {
  await page.goto(programUrl);
  const navigator = page.getByRole("link", { name: /Навигатор дня/ });
  await navigator.waitFor();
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
  return { tabs: 4, practices: paths.length };
}
