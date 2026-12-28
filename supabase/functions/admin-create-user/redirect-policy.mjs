export const RESET_PASSWORD_URL = "https://anday2025.github.io/CleanPlan/reset-password.html";
const approved = new Set([RESET_PASSWORD_URL]);
export function getResetRedirectUrl(body) {
  if (body.redirect_to === undefined) return RESET_PASSWORD_URL;
  return typeof body.redirect_to === "string" && approved.has(body.redirect_to) ? body.redirect_to : null;
}
