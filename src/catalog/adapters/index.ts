import { awinAdapter } from "./awin";
import { demoAdapter } from "./demo";
import { ebayAdapter } from "./ebay";
import type { SourceAdapter } from "./types";

// Add a source here only if it has an official API or a partner feed (see SOURCES.md).
export const ALL_ADAPTERS: SourceAdapter[] = [ebayAdapter, awinAdapter, demoAdapter];

export function enabledAdapters(): SourceAdapter[] {
  return ALL_ADAPTERS.filter((a) => a.enabled());
}
