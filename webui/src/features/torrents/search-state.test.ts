import { beforeEach, describe, expect, it } from "vitest";
import {
  controlsToParams,
  controlsToQueryVariables,
  paramsToControls,
  resolvePublishedAtRange,
} from "./search-state";

describe("torrents search-state", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("round-trips URL query params including ranges, scope, partial match, and nullable facets", () => {
    const initial = paramsToControls({
      query: "ubuntu",
      scope: "files",
      partial: "1",
      page: "2",
      limit: "50",
      content_type: "movie",
      order: "seeders",
      desc: "0",
      size_min: "1000",
      size_max: "5000",
      seeders_min: "5",
      published: "7d",
      facets: "torrent_tag,video_resolution",
      torrent_tag: "linux,iso",
      video_resolution: "V1080p,null",
      torrent: "a".repeat(40),
      tab: "files",
    });

    expect(initial.queryString).toBe("ubuntu");
    expect(initial.searchScope).toBe("files");
    expect(initial.partialMatch).toBe(true);
    expect(initial.page).toBe(2);
    expect(initial.limit).toBe(50);
    expect(initial.contentType).toBe("movie");
    expect(initial.orderBy).toEqual({ field: "seeders", descending: false });
    expect(initial.sizeRange).toEqual({ min: 1000, max: 5000 });
    expect(initial.seedersRange).toEqual({ min: 5, max: undefined });
    expect(initial.publishedRange).toEqual({ preset: "7d" });
    expect(initial.facets.torrentTag).toEqual({
      active: true,
      filter: ["iso", "linux"],
    });
    expect(initial.facets.videoResolution).toEqual({
      active: true,
      filter: ["V1080p", null],
    });
    expect(initial.selectedTorrent).toEqual({
      infoHash: "a".repeat(40),
      tab: "files",
    });

    const serialized = controlsToParams(initial);
    expect(serialized.query).toBe("ubuntu");
    expect(serialized.scope).toBe("files");
    expect(serialized.partial).toBe("1");
    expect(serialized.page).toBe("2");
    expect(serialized.limit).toBe("50");
    expect(serialized.order).toBe("seeders");
    expect(serialized.desc).toBe("0");
    expect(serialized.published).toBe("7d");
    expect(serialized.video_resolution).toBe("V1080p,null");
  });

  it("resolves published presets and custom date ranges", () => {
    const now = new Date("2026-01-10T12:00:00.000Z");
    expect(resolvePublishedAtRange({ preset: "24h" }, now)).toEqual({
      from: "2026-01-09T12:00:00.000Z",
    });
    expect(
      resolvePublishedAtRange({ from: "2026-01-01", to: "2026-01-05" }, now),
    ).toEqual({
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-05T23:59:59.999Z",
    });
  });

  it("builds GraphQL query variables cleanly", () => {
    const ctrl = paramsToControls({
      query: "matrix",
      scope: "name",
      partial: "1",
      content_type: "null",
    });
    const vars = controlsToQueryVariables(ctrl, true);
    expect(vars.input.queryString).toBe("matrix");
    expect(vars.input.searchScope).toBe("name");
    expect(vars.input.partialMatch).toBe(true);
    expect(vars.input.facets?.contentType?.filter).toEqual([null]);
    expect(vars.input.cached).toBe(true);
  });
});
