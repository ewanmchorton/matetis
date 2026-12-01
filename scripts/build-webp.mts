// Переводит фоны и картинки спутника в public в WebP: при том же виде они в 3–5 раз легче JPEG и PNG,
// и приложение открывается быстрее. Исходные JPEG и PNG удаляются, оригиналы остаются в design/.
// Запуск: pnpm images:webp – после того как в public/backgrounds или public/character положили новую картинку.
import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

// Качество подобрано на глаз: ниже на плавных переходах фонов появляются полосы.
const folders = [
  { dir: "public/backgrounds", quality: 82 },
  { dir: "public/character", quality: 85 },
];

for (const { dir, quality } of folders) {
  for (const name of await readdir(dir)) {
    if (!/\.(jpe?g|png)$/i.test(name)) continue;
    const source = path.join(dir, name);
    const target = path.join(dir, name.replace(/\.(jpe?g|png)$/i, ".webp"));
    await sharp(source).webp({ quality, alphaQuality: 100, effort: 6 }).toFile(target);
    const [before, after] = await Promise.all([stat(source), stat(target)]);
    await rm(source);
    console.log(`${target}: ${before.size >> 10} КБ → ${after.size >> 10} КБ`);
  }
}
