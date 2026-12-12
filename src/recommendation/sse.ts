import type { RecommendEvent } from "./types.ts";

export function formatSse(event: RecommendEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}
