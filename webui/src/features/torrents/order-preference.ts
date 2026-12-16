import type * as generated from "@/lib/graphql/generated";

export const ORDER_BY_STORAGE_KEY = "bitmagnet-torrents-order-by";

export type OrderBySelection = {
  field: generated.TorrentContentOrderByField;
  descending: boolean;
};

export const orderByOptions: ReadonlyArray<OrderBySelection> = [
  { field: "relevance", descending: true },
  { field: "published_at", descending: true },
  { field: "updated_at", descending: true },
  { field: "size", descending: true },
  { field: "files_count", descending: true },
  { field: "seeders", descending: true },
  { field: "leechers", descending: true },
  { field: "name", descending: false },
];

export const defaultOrderBy: OrderBySelection = {
  field: "published_at",
  descending: true,
};

export const defaultQueryOrderBy: OrderBySelection = {
  field: "relevance",
  descending: true,
};

export function getStoredOrderBy(): OrderBySelection | undefined {
  if (typeof localStorage === "undefined") {
    return undefined;
  }
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(ORDER_BY_STORAGE_KEY);
  } catch {
    return undefined;
  }
  if (!raw) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "field" in parsed &&
      "descending" in parsed &&
      typeof parsed.field === "string" &&
      typeof parsed.descending === "boolean"
    ) {
      const valid = orderByOptions.some((opt) => opt.field === parsed.field);
      if (valid) {
        return {
          field: parsed.field as generated.TorrentContentOrderByField,
          descending: parsed.descending,
        };
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function setStoredOrderBy(orderBy: OrderBySelection): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(
      ORDER_BY_STORAGE_KEY,
      JSON.stringify({
        field: orderBy.field,
        descending: orderBy.descending,
      }),
    );
  } catch {
    // ignore
  }
}

export function resolveOrderBy(
  hasQuery: boolean,
  explicitDesc?: boolean | null,
): OrderBySelection {
  const stored = getStoredOrderBy();
  if (stored) {
    if (!hasQuery && stored.field === "relevance") {
      return {
        field: defaultOrderBy.field,
        descending: explicitDesc ?? defaultOrderBy.descending,
      };
    }
    return {
      field: stored.field,
      descending: explicitDesc ?? stored.descending,
    };
  }
  return {
    field: hasQuery ? defaultQueryOrderBy.field : defaultOrderBy.field,
    descending: explicitDesc ?? true,
  };
}
