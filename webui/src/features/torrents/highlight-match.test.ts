import { describe, expect, it } from "vitest";
import { extractHighlightTerms, getHighlightSegments } from "./highlight-match";

describe("highlight-match", () => {
  it("extracts terms while skipping negated and non-file field tokens", () => {
    expect(
      extractHighlightTerms('name:matrix file:ubuntu !debian "linux mint"'),
    ).toEqual(["ubuntu", "linux", "mint"]);
  });

  it("handles unrecognized colon prefixes like Re:Zero", () => {
    expect(extractHighlightTerms("Re:Zero")).toEqual(["Zero", "Re"]);
  });

  it("splits text into matched and unmatched segments case-insensitively", () => {
    expect(
      getHighlightSegments("Ubuntu-24.04-desktop.iso", "ubuntu iso"),
    ).toEqual([
      { text: "Ubuntu", matched: true },
      { text: "-24.04-desktop.", matched: false },
      { text: "iso", matched: true },
    ]);
  });

  it("returns original text unmatched when query is empty", () => {
    expect(getHighlightSegments("movie.mkv", "")).toEqual([
      { text: "movie.mkv", matched: false },
    ]);
  });
});
