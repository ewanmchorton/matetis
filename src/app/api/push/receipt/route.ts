import { readJsonObject, withUser } from "@/shared/api/route-helpers";
import { AppError } from "@/shared/lib/app-error";

const receiptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const stages = new Set(["received", "display-accepted", "display-failed"]);

export async function POST(request: Request) {
  return withUser(async (user) => {
    const { receiptId, stage } = await readJsonObject(request);
    if (typeof receiptId !== "string" || !receiptPattern.test(receiptId) || typeof stage !== "string" || !stages.has(stage)) {
      throw new AppError("invalid_receipt", "Некорректная отметка уведомления");
    }
    console.info("phrase-push", { userId: user.id, receiptId, stage });
    return { ok: true };
  });
}
