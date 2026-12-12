import { createHmac, timingSafeEqual } from "node:crypto";

export function offlinePermit(owner: string, day: string, zone: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Не настроена подпись офлайн-программы");
  return createHmac("sha256", secret).update(JSON.stringify(["offline:v1", owner, day, zone])).digest("base64url");
}

export function validPermit(owner: string, day: string, zone: string, signature: unknown) {
  if (typeof signature !== "string" || signature.length !== 43) return false;
  const expected = Buffer.from(offlinePermit(owner, day, zone));
  const supplied = Buffer.from(signature);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
