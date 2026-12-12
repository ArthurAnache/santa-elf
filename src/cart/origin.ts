// Validation comes only from the app's own page (the "Valider" button).
// Browsers add Sec-Fetch-Site to every fetch and scripts cannot change it: "same-origin" means the
// request comes from a page of this app. A request without it (curl, a server, another tool) or
// from another site (cross-site form, link) is refused. This complements the body check
// { confirme: true, origine: "bouton_interface" } and the absence of any voice tool for validate:
// the voice tool runner also runs on our page, so it is kept out by having no validate tool.

export const VALIDATION_ORIGIN_ERROR = "La validation se fait uniquement avec le bouton « Valider » de l'interface.";

export function isFromOwnPage(headers: Headers): boolean {
  if (headers.get("sec-fetch-site") !== "same-origin") return false;
  // Defence in depth: when the browser sends Origin, it must be this host.
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}
