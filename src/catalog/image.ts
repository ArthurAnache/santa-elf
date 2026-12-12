// Product images: one rule for every adapter.
// An image is shown only when the source publishes an https URL for it. Anything else (http,
// relative path, data: URI, empty) is dropped, never fixed up: the UI then shows no image, or the
// demo illustration for fictional items.

export function httpsImageUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
