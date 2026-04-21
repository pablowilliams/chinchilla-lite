import { describe, it, expect } from "vitest";
import { encodeState, decodeState } from "../js/hash-state.js";

describe("hash-state round-trip", () => {
  it("encodes tab/run/logFlops and decodes back", () => {
    const hash = encodeState({ tab: "tab-slider", run: 4, logFlops: 20.5 });
    expect(hash).toContain("tab=tab-slider");
    expect(hash).toContain("run=4");
    expect(hash).toContain("lf=20.50");
    const decoded = decodeState(`#${hash}`);
    expect(decoded.tab).toBe("tab-slider");
    expect(decoded.run).toBe(4);
    expect(decoded.logFlops).toBeCloseTo(20.5, 6);
  });

  it("ignores missing keys", () => {
    expect(decodeState("")).toEqual({});
    expect(decodeState("#")).toEqual({});
  });

  it("drops non-numeric run and lf values", () => {
    const decoded = decodeState("#run=abc&lf=xx");
    expect(decoded.run).toBeUndefined();
    expect(decoded.logFlops).toBeUndefined();
  });
});
