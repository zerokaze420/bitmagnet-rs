import type * as generated from "@/lib/graphql/generated";
import { contentTypeMap, type ContentTypeKey } from "./content-types";
import {
  defaultOrderBy,
  defaultQueryOrderBy,
  orderByOptions,
  resolveOrderBy,
  type OrderBySelection,
} from "./order-preference";

export type FacetInput<TValue = unknown> = {
  active: boolean;
  filter?: TValue[];
};

export const inactiveFacet: FacetInput<never> = { active: false };

export type ContentTypeSelection = ContentTypeKey | null;

export const torrentTabNames = [
  "files",
  "tags",
  "reprocess",
  "delete",
] as const;

export type TorrentTab = (typeof torrentTabNames)[number];

export type TorrentSelection = {
  infoHash: string;
  tab?: TorrentTab;
};

export type NumericRangeFilter = {
  min?: number;
  max?: number;
};

export const publishedPresetOptions = [
  { key: "24h", days: 1 },
  { key: "7d", days: 7 },
  { key: "30d", days: 30 },
  { key: "90d", days: 90 },
  { key: "1y", days: 365 },
] as const;

export type PublishedPresetKey = (typeof publishedPresetOptions)[number]["key"];

export type PublishedRangeFilter = {
  preset?: PublishedPresetKey;
  from?: string;
  to?: string;
};

const GIB = 1024 ** 3;

export const sizeUnitMultiplier = {
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
} as const;

export type SizeUnit = keyof typeof sizeUnitMultiplier;

export const sizePresets: ReadonlyArray<{
  key: string;
  range: NumericRangeFilter;
}> = [
  { key: "under_1gb", range: { max: 1 * GIB } },
  { key: "1_to_5gb", range: { min: 1 * GIB, max: 5 * GIB } },
  { key: "5_to_20gb", range: { min: 5 * GIB, max: 20 * GIB } },
  { key: "over_20gb", range: { min: 20 * GIB } },
];

export const seederPresets = [1, 5, 20, 100] as const;

export const searchScopeOptions: readonly generated.TorrentContentSearchScope[] =
  ["all", "name", "files"] as const;

export const defaultLimit = 20;

export type TorrentSearchFacets = {
  genre: FacetInput<string>;
  language: FacetInput<generated.Language>;
  fileType: FacetInput<generated.FileType>;
  torrentSource: FacetInput<string>;
  torrentTag: FacetInput<string>;
  videoResolution: FacetInput<generated.VideoResolution | null>;
  videoSource: FacetInput<generated.VideoSource | null>;
};

export type TorrentSearchControls = {
  limit: number;
  page: number;
  queryString?: string;
  searchScope?: generated.TorrentContentSearchScope;
  partialMatch?: boolean;
  contentType: ContentTypeSelection;
  orderBy: OrderBySelection;
  sizeRange?: NumericRangeFilter;
  seedersRange?: NumericRangeFilter;
  publishedRange?: PublishedRangeFilter;
  facets: TorrentSearchFacets;
  selectedTorrent?: TorrentSelection;
};

export type FacetKey =
  | "torrent_source"
  | "torrent_tag"
  | "file_type"
  | "language"
  | "genre"
  | "video_resolution"
  | "video_source";

export type FacetSpec = {
  key: FacetKey;
  field: keyof TorrentSearchFacets;
  i18nKey: string;
  allowNull: boolean;
  contentTypes?: ReadonlyArray<generated.ContentType>;
};

export const facetSpecs: ReadonlyArray<FacetSpec> = [
  {
    key: "torrent_source",
    field: "torrentSource",
    i18nKey: "facets.torrent_source",
    allowNull: false,
  },
  {
    key: "torrent_tag",
    field: "torrentTag",
    i18nKey: "facets.torrent_tag",
    allowNull: false,
  },
  {
    key: "file_type",
    field: "fileType",
    i18nKey: "facets.file_type",
    allowNull: false,
  },
  {
    key: "language",
    field: "language",
    i18nKey: "facets.language",
    allowNull: false,
  },
  {
    key: "genre",
    field: "genre",
    i18nKey: "facets.genre",
    allowNull: false,
    contentTypes: ["movie", "tv_show"],
  },
  {
    key: "video_resolution",
    field: "videoResolution",
    i18nKey: "facets.video_resolution",
    allowNull: true,
    contentTypes: ["movie", "tv_show", "xxx"],
  },
  {
    key: "video_source",
    field: "videoSource",
    i18nKey: "facets.video_source",
    allowNull: true,
    contentTypes: ["movie", "tv_show", "xxx"],
  },
];

export function matchesContentType(
  ct: ContentTypeSelection,
  allowed?: ReadonlyArray<generated.ContentType>,
): boolean {
  if (!allowed) {
    return true;
  }
  if (!ct || ct === "null") {
    return false;
  }
  return allowed.includes(ct);
}

export function resolvePublishedAtRange(
  filter?: PublishedRangeFilter,
  now: Date = new Date(),
): generated.DateTimeRangeInput | undefined {
  if (!filter) {
    return undefined;
  }
  if (filter.preset) {
    const preset = publishedPresetOptions.find((p) => p.key === filter.preset);
    if (!preset) {
      return undefined;
    }
    return {
      from: new Date(now.getTime() - preset.days * 86_400_000).toISOString(),
    };
  }
  const from = filter.from ? `${filter.from}T00:00:00.000Z` : undefined;
  const to = filter.to ? `${filter.to}T23:59:59.999Z` : undefined;
  if (!from && !to) {
    return undefined;
  }
  return { from, to };
}

function toIntRangeInput(
  range?: NumericRangeFilter,
): generated.IntRangeInput | undefined {
  if (!range || (range.min === undefined && range.max === undefined)) {
    return undefined;
  }
  return { min: range.min, max: range.max };
}

export function controlsToQueryVariables(
  ctrl: TorrentSearchControls,
  cached = true,
): generated.TorrentContentSearchQueryVariables {
  return {
    input: {
      queryString: ctrl.queryString,
      searchScope:
        ctrl.searchScope && ctrl.searchScope !== "all"
          ? ctrl.searchScope
          : undefined,
      partialMatch: ctrl.partialMatch ? true : undefined,
      limit: ctrl.limit,
      page: ctrl.page,
      totalCount: true,
      hasNextPage: true,
      cached,
      orderBy: [ctrl.orderBy],
      sizeRange: toIntRangeInput(ctrl.sizeRange),
      seedersRange: toIntRangeInput(ctrl.seedersRange),
      publishedAtRange: resolvePublishedAtRange(ctrl.publishedRange),
      facets: {
        contentType: {
          aggregate: true,
          filter: ctrl.contentType
            ? [ctrl.contentType === "null" ? null : ctrl.contentType]
            : undefined,
        },
        genre: ctrl.facets.genre.active
          ? { aggregate: true, filter: ctrl.facets.genre.filter }
          : undefined,
        language: ctrl.facets.language.active
          ? { aggregate: true, filter: ctrl.facets.language.filter }
          : undefined,
        torrentFileType: ctrl.facets.fileType.active
          ? { aggregate: true, filter: ctrl.facets.fileType.filter }
          : undefined,
        torrentSource: ctrl.facets.torrentSource.active
          ? { aggregate: true, filter: ctrl.facets.torrentSource.filter }
          : undefined,
        torrentTag: ctrl.facets.torrentTag.active
          ? { aggregate: true, filter: ctrl.facets.torrentTag.filter }
          : undefined,
        videoResolution: ctrl.facets.videoResolution.active
          ? { aggregate: true, filter: ctrl.facets.videoResolution.filter }
          : undefined,
        videoSource: ctrl.facets.videoSource.active
          ? { aggregate: true, filter: ctrl.facets.videoSource.filter }
          : undefined,
      },
    },
  };
}

export function controlsToBulkSearchInput(
  ctrl: TorrentSearchControls,
): generated.TorrentContentSearchQueryInput {
  const full = controlsToQueryVariables(ctrl, false).input;
  return {
    queryString: full.queryString,
    searchScope: full.searchScope,
    partialMatch: full.partialMatch,
    facets: full.facets,
    sizeRange: full.sizeRange,
    seedersRange: full.seedersRange,
    publishedAtRange: full.publishedAtRange,
  };
}

// URL param serialization / deserialization

function stringParam(
  params: Record<string, unknown>,
  key: string,
): string | undefined {
  const val = params[key];
  if (typeof val !== "string" || !val) {
    return undefined;
  }
  try {
    return decodeURIComponent(val) || undefined;
  } catch {
    return val || undefined;
  }
}

function stringListParam(
  params: Record<string, unknown>,
  key: string,
): string[] | undefined {
  const raw = stringParam(params, key);
  if (!raw) {
    return undefined;
  }
  const unique = Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).sort();
  return unique.length > 0 ? unique : undefined;
}

function intParam(
  params: Record<string, unknown>,
  key: string,
): number | undefined {
  const val = params[key];
  if (typeof val === "number" && Number.isInteger(val) && val >= 0) {
    return val;
  }
  if (typeof val === "string" && /^\d+$/.test(val)) {
    return parseInt(val, 10);
  }
  return undefined;
}

function numericRangeParam(
  params: Record<string, unknown>,
  minKey: string,
  maxKey: string,
): NumericRangeFilter | undefined {
  const min = intParam(params, minKey);
  const max = intParam(params, maxKey);
  if (min === undefined && max === undefined) {
    return undefined;
  }
  return { min, max };
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export function paramsToControls(
  params: Record<string, unknown>,
): TorrentSearchControls {
  const queryString = stringParam(params, "query");
  const rawScope = stringParam(params, "scope");
  const searchScope =
    rawScope &&
    (searchScopeOptions as readonly string[]).includes(rawScope) &&
    rawScope !== "all"
      ? (rawScope as generated.TorrentContentSearchScope)
      : undefined;
  const partialMatch =
    params.partial === "1" || params.partial === 1 ? true : undefined;

  const page = Math.max(1, intParam(params, "page") ?? 1);
  const limit = Math.max(1, intParam(params, "limit") ?? defaultLimit);

  const rawContentType = stringParam(params, "content_type");
  const contentType: ContentTypeSelection =
    rawContentType && rawContentType in contentTypeMap
      ? (rawContentType as ContentTypeKey)
      : null;

  const rawDesc =
    params.desc === "1" || params.desc === 1
      ? true
      : params.desc === "0" || params.desc === 0
        ? false
        : null;
  const rawOrder = stringParam(params, "order");
  const matchedOrder = orderByOptions.find((o) => o.field === rawOrder);
  const orderBy: OrderBySelection = matchedOrder
    ? {
        field:
          matchedOrder.field === "relevance" && !queryString
            ? defaultOrderBy.field
            : matchedOrder.field,
        descending: rawDesc ?? matchedOrder.descending,
      }
    : resolveOrderBy(Boolean(queryString), rawDesc);

  const sizeRange = numericRangeParam(params, "size_min", "size_max");
  const seedersRange = numericRangeParam(params, "seeders_min", "seeders_max");

  let publishedRange: PublishedRangeFilter | undefined;
  const rawPreset = stringParam(params, "published");
  if (rawPreset && publishedPresetOptions.some((p) => p.key === rawPreset)) {
    publishedRange = { preset: rawPreset as PublishedPresetKey };
  } else {
    const rawFrom = stringParam(params, "published_from");
    const rawTo = stringParam(params, "published_to");
    const from = rawFrom && isoDateRegex.test(rawFrom) ? rawFrom : undefined;
    const to = rawTo && isoDateRegex.test(rawTo) ? rawTo : undefined;
    if (from || to) {
      publishedRange = { from, to };
    }
  }

  const activeFacetKeys = new Set(stringListParam(params, "facets") ?? []);

  const parseFacet = <T>(key: FacetKey, allowNull: boolean): FacetInput<T> => {
    const active = activeFacetKeys.has(key);
    const list = stringListParam(params, key);
    const filter = list?.map((v) =>
      allowNull && v === "null" ? (null as T) : (v as T),
    );
    return { active, filter };
  };

  const torrentHash = stringParam(params, "torrent");
  const rawTab = stringParam(params, "tab");
  const selectedTorrent: TorrentSelection | undefined = torrentHash
    ? {
        infoHash: torrentHash,
        tab:
          rawTab && (torrentTabNames as readonly string[]).includes(rawTab)
            ? (rawTab as TorrentTab)
            : undefined,
      }
    : undefined;

  return {
    limit,
    page,
    queryString,
    searchScope,
    partialMatch,
    contentType,
    orderBy,
    sizeRange,
    seedersRange,
    publishedRange,
    facets: {
      genre: parseFacet<string>("genre", false),
      language: parseFacet<generated.Language>("language", false),
      fileType: parseFacet<generated.FileType>("file_type", false),
      torrentSource: parseFacet<string>("torrent_source", false),
      torrentTag: parseFacet<string>("torrent_tag", false),
      videoResolution: parseFacet<generated.VideoResolution | null>(
        "video_resolution",
        true,
      ),
      videoSource: parseFacet<generated.VideoSource | null>(
        "video_source",
        true,
      ),
    },
    selectedTorrent,
  };
}

function isDefaultOrdering(ctrl: TorrentSearchControls): boolean {
  return (
    ctrl.orderBy.descending === true &&
    ctrl.orderBy.field ===
      (ctrl.queryString ? defaultQueryOrderBy.field : defaultOrderBy.field)
  );
}

export function controlsToParams(
  ctrl: TorrentSearchControls,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};

  if (ctrl.queryString) {
    out.query = ctrl.queryString;
  }
  if (ctrl.searchScope && ctrl.searchScope !== "all") {
    out.scope = ctrl.searchScope;
  }
  if (ctrl.partialMatch) {
    out.partial = "1";
  }
  if (ctrl.page > 1) {
    out.page = String(ctrl.page);
  }
  if (ctrl.limit !== defaultLimit) {
    out.limit = String(ctrl.limit);
  }
  if (ctrl.contentType) {
    out.content_type = ctrl.contentType;
  }
  if (!isDefaultOrdering(ctrl)) {
    out.order = ctrl.orderBy.field;
    out.desc = ctrl.orderBy.descending ? "1" : "0";
  }
  if (ctrl.sizeRange?.min !== undefined) {
    out.size_min = String(ctrl.sizeRange.min);
  }
  if (ctrl.sizeRange?.max !== undefined) {
    out.size_max = String(ctrl.sizeRange.max);
  }
  if (ctrl.seedersRange?.min !== undefined) {
    out.seeders_min = String(ctrl.seedersRange.min);
  }
  if (ctrl.seedersRange?.max !== undefined) {
    out.seeders_max = String(ctrl.seedersRange.max);
  }
  if (ctrl.publishedRange?.preset) {
    out.published = ctrl.publishedRange.preset;
  } else {
    if (ctrl.publishedRange?.from) {
      out.published_from = ctrl.publishedRange.from;
    }
    if (ctrl.publishedRange?.to) {
      out.published_to = ctrl.publishedRange.to;
    }
  }

  const activeFacets: string[] = [];
  for (const spec of facetSpecs) {
    const f = ctrl.facets[spec.field];
    if (f.active) {
      activeFacets.push(spec.key);
      if (f.filter && f.filter.length > 0) {
        out[spec.key] = f.filter
          .map((v) => (v === null ? "null" : String(v)))
          .join(",");
      }
    }
  }
  if (activeFacets.length > 0) {
    out.facets = activeFacets.join(",");
  }

  if (ctrl.selectedTorrent) {
    out.torrent = ctrl.selectedTorrent.infoHash;
    if (ctrl.selectedTorrent.tab) {
      out.tab = ctrl.selectedTorrent.tab;
    }
  }

  return out;
}
