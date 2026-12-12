import { isSensitiveText } from "./interests.ts";
import { parseHandle } from "./parseHandle.ts";

export type PublicEvidence = {
  urls: string[];
  display_name?: string;
  description?: string;
};

export function collectEvidence(payload: unknown, handle: string): PublicEvidence {
  const urls = new Set<string>();
  let display_name: string | undefined;
  let description: string | undefined;
  collectListedCitations(payload, urls);
  const output = outputItems(payload);
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const type = String(record.type ?? "");
    if (type === "message") {
      collectAnnotations(record, urls);
      continue;
    }
    if (type === "reasoning") continue;
    walkTool(record, handle, urls, (found) => {
      if (!display_name && found.display_name && !isSensitiveText(found.display_name)) {
        display_name = found.display_name;
      }
      if (!description && found.description && !isSensitiveText(found.description)) {
        description = found.description;
      }
    });
  }
  return {
    urls: [...urls],
    ...(display_name ? { display_name } : {}),
    ...(description ? { description } : {}),
  };
}

export function outputText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") return record.output_text;
  const parts: string[] = [];
  for (const item of outputItems(payload)) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (entry.type !== "message" || !Array.isArray(entry.content)) continue;
    for (const block of entry.content) {
      if (!block || typeof block !== "object") continue;
      const content = block as Record<string, unknown>;
      if (content.type === "output_text" && typeof content.text === "string") parts.push(content.text);
    }
  }
  return parts.join("");
}

function collectListedCitations(payload: unknown, urls: Set<string>): void {
  if (!payload || typeof payload !== "object") return;
  const record = payload as Record<string, unknown>;
  const lists = [record.citations];
  const nested = record.response;
  if (nested && typeof nested === "object") lists.push((nested as Record<string, unknown>).citations);
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === "string") addUrl(item, urls);
      else if (item && typeof item === "object" && typeof (item as Record<string, unknown>).url === "string") {
        addUrl((item as Record<string, unknown>).url as string, urls);
      }
    }
  }
}

export function citationUrl(value: string): string | undefined {
  try {
    const url = new URL(value.replace(/[),.\]]+$/, ""));
    if (url.protocol !== "https:") return undefined;
    url.hash = "";
    return url.toString();
  } catch {
    return undefined;
  }
}

export function summarizeXResponse(payload: unknown): Record<string, unknown> {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const usage = record.usage && typeof record.usage === "object" ? (record.usage as Record<string, unknown>) : {};
  const details =
    usage.server_side_tool_usage_details && typeof usage.server_side_tool_usage_details === "object"
      ? (usage.server_side_tool_usage_details as Record<string, unknown>)
      : {};
  return {
    top_level_keys: Object.keys(record).filter((key) => !/encrypted|authorization|api[_-]?key|secret/i.test(key)),
    x_search_calls: details.x_search_calls ?? 0,
    x_posts_fetched: details.x_posts_fetched ?? 0,
    x_users_fetched: details.x_users_fetched ?? 0,
    output: outputItems(payload).map((item) => summarizeItem(item)),
    citation_urls: collectEvidence(payload, "").urls,
  };
}

function summarizeItem(item: unknown): Record<string, unknown> {
  if (!item || typeof item !== "object") return { type: typeof item };
  const record = item as Record<string, unknown>;
  const content = Array.isArray(record.content) ? record.content : [];
  return {
    type: record.type ?? null,
    ...(typeof record.name === "string" ? { name: record.name } : {}),
    ...(typeof record.status === "string" ? { status: record.status } : {}),
    content_types: content.map((block) =>
      block && typeof block === "object" ? (block as Record<string, unknown>).type ?? null : null,
    ),
    annotation_count: content.reduce((count, block) => {
      if (!block || typeof block !== "object") return count;
      const annotations = (block as Record<string, unknown>).annotations;
      return count + (Array.isArray(annotations) ? annotations.length : 0);
    }, 0),
  };
}

function outputItems(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.output)) return record.output;
  const response = record.response;
  if (response && typeof response === "object" && Array.isArray((response as Record<string, unknown>).output)) {
    return (response as Record<string, unknown>).output as unknown[];
  }
  return [payload];
}

function collectAnnotations(record: Record<string, unknown>, urls: Set<string>): void {
  const buckets = [record.annotations];
  if (Array.isArray(record.content)) {
    for (const block of record.content) {
      if (block && typeof block === "object") buckets.push((block as Record<string, unknown>).annotations);
    }
  }
  for (const bucket of buckets) {
    if (!Array.isArray(bucket)) continue;
    for (const annotation of bucket) {
      if (!annotation || typeof annotation !== "object") continue;
      const entry = annotation as Record<string, unknown>;
      if (typeof entry.url === "string" && String(entry.type ?? "").includes("citation")) {
        addUrl(entry.url, urls);
      }
    }
  }
}

function walkTool(
  value: unknown,
  handle: string,
  urls: Set<string>,
  onProfile: (profile: { display_name?: string; description?: string }) => void,
): void {
  if (Array.isArray(value)) {
    for (const item of value) walkTool(item, handle, urls, onProfile);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const foundHandle = firstString(record, ["username", "screen_name", "handle", "user_name"]);
  const parsed = foundHandle ? parseHandle(foundHandle) : undefined;
  if (parsed && parsed.toLowerCase() === handle.toLowerCase()) {
    const display_name = firstString(record, ["name", "display_name"]);
    const description = firstString(record, ["description", "bio"]);
    onProfile({
      ...(display_name ? { display_name: display_name.replace(/\s+/g, " ").trim().slice(0, 80) } : {}),
      ...(description ? { description: description.replace(/\s+/g, " ").trim().slice(0, 180) } : {}),
    });
  }
  for (const [key, child] of Object.entries(record)) {
    if (URL_KEYS.has(key)) addUrlValue(child, urls);
    walkTool(child, handle, urls, onProfile);
  }
}

const URL_KEYS = new Set([
  "url",
  "urls",
  "profile_url",
  "expanded_url",
  "preuve_url",
]);

function addUrlValue(value: unknown, urls: Set<string>): void {
  if (typeof value === "string") addUrl(value, urls);
  if (Array.isArray(value)) {
    for (const item of value) if (typeof item === "string") addUrl(item, urls);
  }
}

function addUrl(value: string, urls: Set<string>): void {
  const url = citationUrl(value);
  if (url) urls.add(url);
}

function firstString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}
