// Письмо с кодом входа по макету design/email. Код и пояснение – живой текст, не картинка.
// Картинками идут только логотип и стеклянная скульптура.

import { appPath } from "@/shared/config/app-path";
const IVORY = "#FAF7F2";
const SAND = "#E8E1D6";
const GRAPHITE = "#292C28";
const SECONDARY = "#5F635D";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

/** Адрес картинки письма на этом сайте. */
export function emailAssetUrl(file: string) {
  const origin = (process.env.BETTER_AUTH_URL ?? "http://localhost:4317").replace(/\/$/, "");
  return new URL(appPath(`/email/${file}`), origin).href;
}

/** Текст письма на случай, если почта не показывает оформление. */
export function signInCodeText(code: string, minutes: number) {
  return `Ваш код для входа: ${code}\n\nКод действует ${minutes} минут. Если вы не входили в МАТЭТИС, просто удалите это письмо.`;
}

/** Оформленное письмо. Код – шесть цифр одной строкой, промежутки задаёт стиль. */
export function signInCodeHtml(code: string, minutes: number) {
  const logo = emailAssetUrl("matetis-logo.png");
  const sculpture = emailAssetUrl("matetis-sculpture.png");
  const safeCode = escapeHtml(code);
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Код для входа в МАТЭТИС</title>
</head>
<body style="margin:0; padding:0; background:${IVORY};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${IVORY};">
    <tr>
      <td align="center">
        <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:100%; max-width:480px; background:${IVORY};">
          <tr>
            <td style="padding:32px 0 0 24px;" align="left" valign="top">
              <img src="${logo}" width="160" height="40" alt="МАТЭТИС" style="display:block; border:0; width:160px; height:40px;">
            </td>
            <td style="padding:16px 24px 0 0;" align="right" valign="top" width="152">
              <img src="${sculpture}" width="128" height="96" alt="Стеклянная скульптура" style="display:block; border:0; width:128px; height:96px;">
            </td>
          </tr>
          <tr>
            <td colspan="2" align="center" style="padding:40px 24px 16px; font-family:Manrope, Arial, sans-serif; font-size:17px; line-height:25px; font-weight:400; color:${GRAPHITE};">
              Ваш код для входа:
            </td>
          </tr>
          <tr>
            <td colspan="2" align="center" style="padding:0 24px;">
              <table role="presentation" width="320" cellpadding="0" cellspacing="0" style="width:320px; max-width:100%; background:${SAND}; border-radius:16px;">
                <tr>
                  <td align="center" height="88" style="height:88px; font-family:Manrope, Arial, sans-serif; font-size:40px; line-height:58px; font-weight:500; letter-spacing:8px; color:${GRAPHITE};">
                    ${safeCode}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td colspan="2" align="center" style="padding:24px 32px 32px; font-family:Manrope, Arial, sans-serif; font-size:15px; line-height:21px; font-weight:400; color:${SECONDARY};">
              Код действует ${minutes} минут. Если вы не входили в МАТЭТИС, просто удалите это письмо.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
