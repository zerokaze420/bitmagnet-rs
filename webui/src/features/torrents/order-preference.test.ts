import { beforeEach, describe, expect, it } from "vitest";
import {
  getStoredOrderBy,
  ORDER_BY_STORAGE_KEY,
  resolveOrderBy,
  setStoredOrderBy,
} from "./order-preference";

describe("order-preference", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns default ordering when nothing is stored", () => {
    expect(resolveOrderBy(false)).toEqual({
      field: "published_at",
      descending: true,
    });
    expect(resolveOrderBy(true)).toEqual({
      field: "relevance",
      descending: true,
    });
  });

  it("persists and restores valid ordering preferences", () => {
    setStoredOrderBy({ field: "seeders", descending: false });
    expect(getStoredOrderBy()).toEqual({
      field: "seeders",
      descending: false,
    });
    expect(resolveOrderBy(false)).toEqual({
      field: "seeders",
      descending: false,
    });
  });

  it("falls back from relevance to published_at when query is empty", () => {
    setStoredOrderBy({ field: "relevance", descending: true });
    expect(resolveOrderBy(false)).toEqual({
      field: "published_at",
      descending: true,
    });
    expect(resolveOrderBy(true)).toEqual({
      field: "relevance",
      descending: true,
    });
  });

  it("ignores malformed localStorage data", () => {
    localStorage.setItem(ORDER_BY_STORAGE_KEY, "{not-json");
    expect(getStoredOrderBy()).toBeUndefined();
    localStorage.setItem(
      ORDER_BY_STORAGE_KEY,
      JSON.stringify({ field: "invalid_field", descending: true }),
    );
    expect(getStoredOrderBy()).toBeUndefined();
  });
});
