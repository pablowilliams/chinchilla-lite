import { describe, it, expect } from "vitest";
import { linearScale, logScale, logTicks, linearTicks } from "../js/svg-chart.js";

describe("linearScale", () => {
  it("maps endpoints to range endpoints", () => {
    const s = linearScale([0, 100], [0, 500]);
    expect(s(0)).toBe(0);
    expect(s(100)).toBe(500);
  });
  it("interpolates linearly", () => {
    const s = linearScale([0, 10], [0, 100]);
    expect(s(5)).toBe(50);
  });
});

describe("logScale", () => {
  it("maps endpoints to range endpoints", () => {
    const s = logScale([1, 1000], [0, 300]);
    expect(s(1)).toBeCloseTo(0, 9);
    expect(s(1000)).toBeCloseTo(300, 9);
  });
  it("spaces decades evenly", () => {
    const s = logScale([1, 1000], [0, 300]);
    expect(s(10)).toBeCloseTo(100, 9);
    expect(s(100)).toBeCloseTo(200, 9);
  });
  it("clamps non-positive values to the low end", () => {
    const s = logScale([1, 1000], [0, 300]);
    expect(s(-5)).toBe(0);
  });
});

describe("logTicks", () => {
  it("returns one tick per decade within range", () => {
    const ticks = logTicks(1, 1000);
    expect(ticks).toEqual([1, 10, 100, 1000]);
  });
  it("returns only ticks inside the domain", () => {
    const ticks = logTicks(30, 300);
    expect(ticks).toEqual([100]);
  });
});

describe("linearTicks", () => {
  it("returns pleasant round numbers", () => {
    const ticks = linearTicks(0, 10, 5);
    expect(ticks).toEqual([0, 2, 4, 6, 8, 10]);
  });
  it("handles zero span", () => {
    expect(linearTicks(5, 5)).toEqual([5]);
  });
});
