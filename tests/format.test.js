import { describe, it, expect } from "vitest";
import { clamp, clamp01, formatBytes, formatPercent, roundTo, throttle10Percent } from "../js/format.js";

describe("clamp", () => {
  it("clamps below minimum", () => {
    expect(clamp(-1, 0, 10)).toBe(0);
  });
  it("clamps above maximum", () => {
    expect(clamp(11, 0, 10)).toBe(10);
  });
  it("passes values in range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });
  it("handles NaN by returning minimum", () => {
    expect(clamp(Number.NaN, 0, 10)).toBe(0);
  });
});

describe("clamp01", () => {
  it("clamps to the unit interval", () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(0.25)).toBe(0.25);
  });
});

describe("formatBytes", () => {
  it("labels small byte counts", () => {
    expect(formatBytes(512)).toBe("512 B");
  });
  it("scales to KB/MB/GB", () => {
    expect(formatBytes(1024)).toBe("1.00 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.00 MB");
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.00 GB");
  });
});

describe("formatPercent", () => {
  it("renders zero, middle, and one", () => {
    expect(formatPercent(0)).toBe("0 percent");
    expect(formatPercent(0.5)).toBe("50 percent");
    expect(formatPercent(1)).toBe("100 percent");
  });
});

describe("roundTo", () => {
  it("rounds to the requested digits", () => {
    expect(roundTo(1.23456, 2)).toBeCloseTo(1.23, 6);
    expect(roundTo(1.23456, 4)).toBeCloseTo(1.2346, 6);
  });
});

describe("throttle10Percent", () => {
  it("fires at each ten percent boundary", () => {
    expect(throttle10Percent(19, 20)).toBe(true);
    expect(throttle10Percent(20, 21)).toBe(false);
    expect(throttle10Percent(29, 30)).toBe(true);
  });
});
