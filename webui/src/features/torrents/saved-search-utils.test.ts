import { describe, expect, it } from "vitest";
import type * as generated from "@/lib/graphql/generated";
import {
  controlsToSavedSearchParams,
  savedSearchToControls,
  slugifySavedSearchName,
  suggestSavedSearchName,
} from "./saved-search-utils";
import { paramsToControls } from "./search-state";

describe("saved-search-utils", () => {
  it("slugifies saved search names cleanly", () => {
    expect(slugifySavedSearchName("  4K Sci-Fi Movies!!  ")).toBe(
      "4k-sci-fi-movies",
    );
  });

  it("suggests descriptive names from active search controls", () => {
    const ctrl = paramsToControls({
      query: "dune",
      content_type: "movie",
      facets: "video_resolution,torrent_tag",
      video_resolution: "V2160p",
      torrent_tag: "hdr",
    });
    expect(suggestSavedSearchName(ctrl)).toBe("dune - movie - 2160p - #hdr");
  });

  it("round-trips controls through SavedSearchParams including nullable facets", () => {
    const ctrl = paramsToControls({
      query: "linux",
      scope: "files",
      partial: "1",
      content_type: "movie",
      facets: "video_resolution,torrent_tag",
      video_resolution: "V1080p,null",
      torrent_tag: "verified",
    });
    const params = controlsToSavedSearchParams(ctrl);
    expect(params.facets?.videoResolution).toEqual(["V1080p", "null"]);

    const mockSaved: generated.SavedSearchFieldsFragment = {
      id: "ss-1",
      name: "Linux",
      slug: "linux",
      feedEnabled: true,
      feedLimit: 50,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      queryParams: {
        queryString: params.queryString ?? null,
        searchScope: params.searchScope ?? null,
        partialMatch: params.partialMatch ?? null,
        contentType: params.contentType ?? null,
        sizeRange: null,
        seedersRange: null,
        publishedRange: null,
        facets: {
          genre: null,
          language: null,
          fileType: null,
          torrentSource: null,
          torrentTag: params.facets?.torrentTag ?? null,
          videoResolution: params.facets?.videoResolution ?? null,
          videoSource: null,
        },
        orderBy: params.orderBy
          ? {
              field: params.orderBy.field,
              descending: Boolean(params.orderBy.descending),
            }
          : null,
      },
    };

    const restored = savedSearchToControls(mockSaved, 20);
    expect(restored.queryString).toBe("linux");
    expect(restored.searchScope).toBe("files");
    expect(restored.partialMatch).toBe(true);
    expect(restored.facets.videoResolution).toEqual({
      active: true,
      filter: ["V1080p", null],
    });
    expect(restored.facets.torrentTag).toEqual({
      active: true,
      filter: ["verified"],
    });
  });
});
