// Слои меркабы для кружков: из design/ava merkaba в public/merkaba, по 512 px, WebP.
// Превью не копируется: оно нужно только чтобы снять цвет буквы, в приложении буква рисуется сама.
// Запуск: node scripts/build-merkaba.mts
import { mkdir } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const src = "design/ava merkaba";
const out = "public/merkaba";

// У Самурая задний слой в файле назван с опечаткой: samuarai.
const layers: [slug: string, back: string, front: string][] = [
  ["healer", "merkaba-healer-back.png", "merkaba-healer-front.png"],
  ["idealist", "merkaba-idealist-back.png", "merkaba-idealist-front.png"],
  ["leader", "merkaba-leader-back.png", "merkaba-leader-front.png"],
  ["pragmatic", "merkaba-pragmatic-back.png", "merkaba-pragmatic-front.png"],
  ["thinker", "merkaba-thinker-back.png", "merkaba-thinker-front.png"],
  ["achiever", "merkaba-achiever-back.png", "merkaba-achiever-front.png"],
  ["radikal", "merkaba-radikal-back.png", "merkaba-radikal-front.png"],
  ["perfictionist", "merkaba-perfictionist-back.png", "merkaba-perfictionist-front.png"],
  ["helper", "merkaba-helper-back.png", "merkaba-helper-front.png"],
  ["skeptik", "merkaba-skeptik-back.png", "merkaba-skeptik-front.png"],
  ["samurai", "merkaba-samuarai-back.png", "merkaba-samurai-front.png"],
  ["osnova", "merkaba-osnova-back.png", "merkaba-osnova-front.png"],
];

await mkdir(out, { recursive: true });

for (const [slug, back, front] of layers) {
  for (const [part, file] of [["back", back], ["front", front]] as const) {
    const target = path.join(out, `${slug}-${part}.webp`);
    const info = await sharp(path.join(src, file))
      .resize(512, 512)
      .webp({ quality: 90, alphaQuality: 100, effort: 6 })
      .toFile(target);
    console.log(`${target}: ${info.size >> 10} КБ`);
  }
}
