import { getFeedsBaseUrl } from "@/lib/env";
import type * as generated from "@/lib/graphql/generated";
import { contentTypeMap } from "./content-types";
import { defaultOrderBy, defaultQueryOrderBy } from "./order-preference";
import {
  inactiveFacet,
  publishedPresetOptions,
  type ContentTypeSelection,
  type PublishedPresetKey,
  type PublishedRangeFilter,
  type TorrentSearchControls,
} from "./search-state";

const nonSlugRegex = /[^a-z0-9]+/g;

export const slugifySavedSearchName = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(nonSlugRegex, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");

export const buildFeedUrl = (slug: string): string =>
  `${getFeedsBaseUrl()}${encodeURIComponent(slug)}`;

const encodeNullableFacetValues = <T extends string>(
  values?: Array<T | null>,
): string[] | undefined => {
  if (!values?.length) {
    return undefined;
  }
  return values.map((v) => (v === null ? "null" : v));
};

const decodeNullableFacetValues = <T extends string>(
  values?: string[] | null,
): Array<T | null> | undefined => {
  if (!values?.length) {
    return undefined;
  }
  return values.map((v) => (v === "null" ? null : (v as T)));
};

export const controlsToSavedSearchParams = (
  ctrl: TorrentSearchControls,
): generated.SavedSearchParamsInput => {
  const facets: generated.SavedSearchFacetsInput = {
    genre: ctrl.facets.genre.filter?.length
      ? ctrl.facets.genre.filter
      : undefined,
    language: ctrl.facets.language.filter?.length
      ? ctrl.facets.language.filter
      : undefined,
    fileType: ctrl.facets.fileType.filter?.length
      ? ctrl.facets.fileType.filter
      : undefined,
    torrentSource: ctrl.facets.torrentSource.filter?.length
      ? ctrl.facets.torrentSource.filter
      : undefined,
    torrentTag: ctrl.facets.torrentTag.filter?.length
      ? ctrl.facets.torrentTag.filter
      : undefined,
    videoResolution: encodeNullableFacetValues(
      ctrl.facets.videoResolution.filter,
    ),
    videoSource: encodeNullableFacetValues(ctrl.facets.videoSource.filter),
  };

  return {
    queryString: ctrl.queryString?.trim() || undefined,
    searchScope:
      ctrl.searchScope && ctrl.searchScope !== "all"
        ? ctrl.searchScope
        : undefined,
    partialMatch: ctrl.partialMatch ? true : undefined,
    contentType: ctrl.contentType ?? undefined,
    sizeRange:
      ctrl.sizeRange &&
      (ctrl.sizeRange.min !== undefined || ctrl.sizeRange.max !== undefined)
        ? { min: ctrl.sizeRange.min, max: ctrl.sizeRange.max }
        : undefined,
    seedersRange:
      ctrl.seedersRange &&
      (ctrl.seedersRange.min !== undefined ||
        ctrl.seedersRange.max !== undefined)
        ? { min: ctrl.seedersRange.min, max: ctrl.seedersRange.max }
        : undefined,
    publishedRange: ctrl.publishedRange
      ? ctrl.publishedRange.preset
        ? { preset: ctrl.publishedRange.preset }
        : {
            from: ctrl.publishedRange.from || undefined,
            to: ctrl.publishedRange.to || undefined,
          }
      : undefined,
    facets,
    orderBy: {
      field: ctrl.orderBy.field,
      descending: ctrl.orderBy.descending,
    },
  };
};

export const savedSearchToControls = (
  saved: generated.SavedSearchFieldsFragment,
  limit = 20,
): TorrentSearchControls => {
  const qp = saved.queryParams;
  const queryString = qp.queryString?.trim() || undefined;

  let contentType: ContentTypeSelection = null;
  if (qp.contentType && qp.contentType in contentTypeMap) {
    contentType = qp.contentType as ContentTypeSelection;
  }

  const sizeRange =
    qp.sizeRange && (qp.sizeRange.min != null || qp.sizeRange.max != null)
      ? {
          min: qp.sizeRange.min ?? undefined,
          max: qp.sizeRange.max ?? undefined,
        }
      : undefined;

  const seedersRange =
    qp.seedersRange &&
    (qp.seedersRange.min != null || qp.seedersRange.max != null)
      ? {
          min: qp.seedersRange.min ?? undefined,
          max: qp.seedersRange.max ?? undefined,
        }
      : undefined;

  let publishedRange: PublishedRangeFilter | undefined;
  if (qp.publishedRange) {
    if (
      qp.publishedRange.preset &&
      publishedPresetOptions.some((p) => p.key === qp.publishedRange?.preset)
    ) {
      publishedRange = {
        preset: qp.publishedRange.preset as PublishedPresetKey,
      };
    } else if (qp.publishedRange.from || qp.publishedRange.to) {
      publishedRange = {
        from: qp.publishedRange.from ?? undefined,
        to: qp.publishedRange.to ?? undefined,
      };
    }
  }

  const orderBy = qp.orderBy
    ? qp.orderBy.field === "relevance" && !queryString
      ? defaultOrderBy
      : {
          field: qp.orderBy.field,
          descending: qp.orderBy.descending,
        }
    : queryString
      ? defaultQueryOrderBy
      : defaultOrderBy;

  const f = qp.facets;
  const makeFacet = <T>(values?: T[] | null) =>
    values?.length ? { active: true, filter: values } : inactiveFacet;

  return {
    limit,
    page: 1,
    queryString,
    searchScope:
      qp.searchScope && qp.searchScope !== "all" ? qp.searchScope : undefined,
    partialMatch: qp.partialMatch ? true : undefined,
    contentType,
    orderBy,
    sizeRange,
    seedersRange,
    publishedRange,
    facets: {
      genre: makeFacet(f.genre),
      language: makeFacet(
        f.language as generated.Language[] | null | undefined,
      ),
      fileType: makeFacet(
        f.fileType as generated.FileType[] | null | undefined,
      ),
      torrentSource: makeFacet(f.torrentSource),
      torrentTag: makeFacet(f.torrentTag),
      videoResolution: makeFacet(
        decodeNullableFacetValues<generated.VideoResolution>(f.videoResolution),
      ),
      videoSource: makeFacet(
        decodeNullableFacetValues<generated.VideoSource>(f.videoSource),
      ),
    },
  };
};

export const suggestSavedSearchName = (ctrl: TorrentSearchControls): string => {
  const parts: string[] = [];
  if (ctrl.queryString?.trim()) {
    parts.push(ctrl.queryString.trim());
  }
  if (ctrl.contentType && ctrl.contentType !== "null") {
    parts.push(ctrl.contentType.replace("_", " "));
  }
  if (ctrl.facets.videoResolution.filter?.length) {
    parts.push(
      ctrl.facets.videoResolution.filter
        .map((r) => (r ? String(r).slice(1) : "unknown"))
        .join("/"),
    );
  }
  if (ctrl.facets.torrentTag.filter?.length) {
    parts.push(ctrl.facets.torrentTag.filter.map((t) => `#${t}`).join(" "));
  }
  return parts.join(" - ").slice(0, 120);
};
