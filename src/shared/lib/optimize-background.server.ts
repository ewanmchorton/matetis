import sharp from "sharp";

const imageFormats = new Set(["jpeg", "png", "webp"]);

export async function optimizeBackground(bytes: Buffer): Promise<Buffer> {
  const image = sharp(bytes, { limitInputPixels: 40_000_000 });
  const { format } = await image.metadata();
  if (!format || !imageFormats.has(format)) throw new Error("Unsupported image format");
  return image.autoOrient()
    .resize({ width: 780, height: 1800, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}
