import { describe, expect, it } from "vitest";
import { deviceFlakeCap } from "./snow";

describe("deviceFlakeCap", () => {
  it("gives low-end devices fewer flakes", () => {
    expect(deviceFlakeCap({ cores: 4, memoryGb: 8 })).toBe(90);
    expect(deviceFlakeCap({ cores: 8, memoryGb: 4 })).toBe(90);
  });
  it("treats unknown values as mid-range", () => {
    expect(deviceFlakeCap({})).toBe(160);
  });
  it("allows more on strong machines and caps phones", () => {
    expect(deviceFlakeCap({ cores: 12, memoryGb: 16 })).toBe(220);
    expect(deviceFlakeCap({ cores: 12, memoryGb: 16, coarsePointer: true })).toBe(80);
  });
});
