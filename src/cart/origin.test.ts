import { describe, expect, it } from "vitest";
import { isFromOwnPage } from "./origin";

const h = (init: Record<string, string>) => new Headers(init);

describe("validation origin", () => {
  it("accepts a fetch from the app's own page", () => {
    expect(isFromOwnPage(h({ "sec-fetch-site": "same-origin", origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
  });
  it("refuses a request without browser fetch metadata (curl, server, script)", () => {
    expect(isFromOwnPage(h({}))).toBe(false);
  });
  it("refuses another site", () => {
    expect(isFromOwnPage(h({ "sec-fetch-site": "cross-site", origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
  });
  it("refuses a same-origin claim whose Origin is another host", () => {
    expect(isFromOwnPage(h({ "sec-fetch-site": "same-origin", origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
  });
});
