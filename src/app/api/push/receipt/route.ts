import { readJsonObject, withUser } from "@/shared/api/route-helpers";
import { AppError } from "@/shared/lib/app-error";
import { recordPushReceipt } from "@/shared/push/attempts.server";

const receiptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function POST(request: Request) {
  return withUser(async (user) => {
    const { receiptId, stage, listed } = await readJsonObject(request);
    if (
      typeof receiptId !== "string" || !receiptPattern.test(receiptId) ||
      (stage !== "received" && stage !== "display-accepted" && stage !== "display-failed") ||
      (listed !== undefined && typeof listed !== "boolean")
    ) {
      throw new AppError("invalid_receipt", "Некорректная отметка уведомления");
    }
    await recordPushReceipt(user.id, receiptId, stage, listed);
    return { ok: true };
  });
}
