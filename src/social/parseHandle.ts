const HANDLE = /^[A-Za-z0-9_]{1,15}$/;

export function parseHandle(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (HANDLE.test(trimmed.replace(/^@/, ""))) return trimmed.replace(/^@/, "");
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "x.com" && host !== "twitter.com" && host !== "mobile.twitter.com") return undefined;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length !== 1) return undefined;
    const handle = parts[0];
    if (!handle || !HANDLE.test(handle)) return undefined;
    return handle;
  } catch {
    return undefined;
  }
}

export function profileUrl(handle: string): string {
  return `https://x.com/${handle}`;
}

export function canonicalHandle(value: string): string {
  const handle = parseHandle(value);
  return handle ?? value.replace(/^@/, "");
}
