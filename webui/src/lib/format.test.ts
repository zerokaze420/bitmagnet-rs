import { describe, expect, it } from "vitest";
import {
  durationToSeconds,
  formatFilesize,
  formatIntEstimate,
  formatSecondsDuration,
  parseDuration,
} from "./format";

describe("format utilities", () => {
  it("formats filesize in base 2 and base 10", () => {
    expect(formatFilesize(1024, "en", 2)).toBe("1 KiB");
    expect(formatFilesize(1000, "en", 10)).toBe("1 kB");
  });

  it("formats integer estimates with rounding and tilde prefix", () => {
    expect(formatIntEstimate(12345, "en", true, 2)).toBe("~12,000");
    expect(formatIntEstimate(12345, "en", false)).toBe("12,345");
    expect(formatIntEstimate(0, "en", true)).toBe("~0");
  });

  it("parses ISO 8601 durations and converts to seconds", () => {
    expect(parseDuration("PT1H30M")).toEqual({
      years: undefined,
      months: undefined,
      weeks: undefined,
      days: undefined,
      hours: 1,
      minutes: 30,
      seconds: undefined,
    });
    expect(durationToSeconds("PT1H30M", new Date("2025-01-01T00:00:00Z"))).toBe(
      5400,
    );
    expect(durationToSeconds("PT2.5S", new Date("2025-01-01T00:00:00Z"))).toBe(
      2.5,
    );
  });

  it("rejects invalid ISO 8601 durations", () => {
    expect(() => parseDuration("invalid")).toThrow(RangeError);
    expect(() => parseDuration("PT1.5H2.5M")).toThrow(RangeError);
  });

  it("formats seconds duration concisely", () => {
    expect(formatSecondsDuration(0, "en")).toBe("0");
    expect(formatSecondsDuration(null, "en")).toBe("0");
    expect(formatSecondsDuration(90, "en")).toContain("1 minute");
  });
});
