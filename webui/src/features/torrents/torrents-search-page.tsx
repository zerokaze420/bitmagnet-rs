import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  PanelLeft,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Paginator } from "@/components/paginator/paginator";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/lib/auth/auth-context";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { contentTypeMap, type ContentTypeKey } from "./content-types";
import {
  defaultOrderBy,
  defaultQueryOrderBy,
  getStoredOrderBy,
  orderByOptions,
  setStoredOrderBy,
} from "./order-preference";
import { SavedSearchDialog } from "./saved-search-dialog";
import { savedSearchToControls } from "./saved-search-utils";
import {
  controlsToBulkSearchInput,
  controlsToParams,
  controlsToQueryVariables,
  facetSpecs,
  inactiveFacet,
  matchesContentType,
  paramsToControls,
  searchScopeOptions,
  type ContentTypeSelection,
  type FacetSpec,
  type TorrentSearchControls,
  type TorrentTab,
} from "./search-state";
import { TorrentsBulkActions } from "./torrents-bulk-actions";
import { TorrentsSidebar } from "./torrents-sidebar";
import { TorrentsTable } from "./torrents-table";

export function TorrentsSearchPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;

  const controls = useMemo(() => paramsToControls(rawSearch), [rawSearch]);

  const [draftQuery, setDraftQuery] = useState<{
    base: string;
    value: string;
  } | null>(null);
  const queryInput =
    draftQuery && draftQuery.base === (controls.queryString ?? "")
      ? draftQuery.value
      : (controls.queryString ?? "");
  const setQueryInput = (value: string) =>
    setDraftQuery({ base: controls.queryString ?? "", value });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [seenContentTypes, setSeenContentTypes] = useState<Set<ContentTypeKey>>(
    () => new Set(),
  );
  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(
    () => new Set(),
  );
  const [activeSavedSearchId, setActiveSavedSearchId] = useState<string | null>(
    null,
  );
  const [savedDialogState, setSavedDialogState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    savedSearch?: generated.SavedSearchFieldsFragment;
  }>({ open: false, mode: "create" });
  const [refreshNonce, setRefreshNonce] = useState(0);

  const updateControls = useCallback(
    (updater: (prev: TorrentSearchControls) => TorrentSearchControls) => {
      const next = updater(controls);
      void navigate({
        to: "/torrents",
        search: controlsToParams(next),
        replace: true,
      });
    },
    [controls, navigate],
  );

  // Document title
  const contentTypeTitle =
    controls.contentType && controls.contentType !== "null"
      ? t(contentTypeMap[controls.contentType].pluralKey)
      : null;

  useDocumentTitle([
    controls.queryString,
    contentTypeTitle,
    controls.page > 1 ? t("paginator.page_x", { x: controls.page }) : null,
    t("routes.torrents"),
  ]);

  // Queries
  const queryVariables = useMemo(
    () => controlsToQueryVariables(controls, refreshNonce === 0),
    [controls, refreshNonce],
  );

  const searchQuery = useQuery({
    queryKey: ["torrentContentSearch", queryVariables, refreshNonce],
    queryFn: async ({ signal }) => {
      const data = await api.torrentContentSearch(queryVariables, signal);
      const aggs = data.aggregations.contentType;
      if (aggs?.length) {
        setSeenContentTypes((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const agg of aggs) {
            const key = (agg.value ?? "null") as ContentTypeKey;
            if (key in contentTypeMap && !next.has(key)) {
              next.add(key);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      return data;
    },
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (searchQuery.error) {
      toast.error(
        searchQuery.error instanceof Error
          ? searchQuery.error.message
          : String(searchQuery.error),
      );
    }
  }, [searchQuery.error]);

  const savedSearchesQuery = useQuery({
    queryKey: ["savedSearches"],
    queryFn: ({ signal }) => api.savedSearchList(signal),
    staleTime: 30_000,
  });

  const deleteSavedSearchMutation = useMutation({
    mutationFn: (id: string) => api.savedSearchDelete(id),
    onSuccess: (_, id) => {
      if (activeSavedSearchId === id) {
        setActiveSavedSearchId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ["savedSearches"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const items = useMemo(
    () => searchQuery.data?.items ?? [],
    [searchQuery.data?.items],
  );

  const activeSelectedHashes = useMemo(() => {
    if (selectedHashes.size === 0) return selectedHashes;
    const valid = new Set(items.map((i) => i.infoHash));
    const next = new Set<string>();
    for (const h of selectedHashes) {
      if (valid.has(h)) next.add(h);
    }
    return next;
  }, [items, selectedHashes]);

  const selectedItems = useMemo(
    () => items.filter((i) => activeSelectedHashes.has(i.infoHash)),
    [items, activeSelectedHashes],
  );

  const bulkSearchInput = useMemo(
    () => controlsToBulkSearchInput(controls),
    [controls],
  );
  const bulkSearchKey = useMemo(
    () => JSON.stringify(bulkSearchInput),
    [bulkSearchInput],
  );

  // Handlers
  const submitQuery = (raw: string | null) => {
    const trimmed = raw?.trim() || undefined;
    setRefreshNonce(0);
    updateControls((prev) => {
      const changed = trimmed !== prev.queryString;
      let nextOrderBy = prev.orderBy;
      if (trimmed && changed) {
        nextOrderBy = getStoredOrderBy() ?? defaultQueryOrderBy;
      } else if (!trimmed && prev.orderBy.field === "relevance") {
        const stored = getStoredOrderBy();
        nextOrderBy =
          stored && stored.field !== "relevance" ? stored : defaultOrderBy;
      }
      return {
        ...prev,
        queryString: trimmed,
        orderBy: nextOrderBy,
        page: changed ? 1 : prev.page,
      };
    });
  };

  const handleSearchFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitQuery(queryInput);
  };

  const handleSelectContentType = (ct: ContentTypeSelection) => {
    setRefreshNonce(0);
    updateControls((prev) => {
      const nextFacets = { ...prev.facets };
      for (const spec of facetSpecs) {
        if (!matchesContentType(ct, spec.contentTypes)) {
          nextFacets[spec.field] = inactiveFacet as never;
        }
      }
      return {
        ...prev,
        contentType: ct,
        page: 1,
        facets: nextFacets,
      };
    });
  };

  const handleToggleFacetOpen = (spec: FacetSpec, open: boolean) => {
    setRefreshNonce(0);
    updateControls((prev) => {
      const current = prev.facets[spec.field];
      const hadFilter = Boolean(current.filter && current.filter.length > 0);
      return {
        ...prev,
        page: !open && hadFilter ? 1 : prev.page,
        facets: {
          ...prev.facets,
          [spec.field]: open
            ? { ...current, active: true }
            : { active: false, filter: undefined },
        },
      };
    });
  };

  const handleToggleFacetValue = (spec: FacetSpec, value: string | null) => {
    setRefreshNonce(0);
    updateControls((prev) => {
      const current = prev.facets[spec.field];
      const existing =
        (current.filter as Array<string | null> | undefined) ?? [];
      let nextFilter: Array<string | null> | undefined;

      if (existing.length === 0) {
        nextFilter = [value];
      } else if (existing.includes(value)) {
        const filtered = existing.filter((v) => v !== value);
        nextFilter = filtered.length > 0 ? filtered : undefined;
      } else {
        nextFilter = [...existing, value].sort((a, b) =>
          String(a ?? "").localeCompare(String(b ?? "")),
        );
      }

      return {
        ...prev,
        page: 1,
        facets: {
          ...prev.facets,
          [spec.field]: {
            active: true,
            filter: nextFilter,
          },
        },
      };
    });
  };

  const handleSelectOrderBy = (field: generated.TorrentContentOrderByField) => {
    const effectiveField =
      field === "relevance" && !controls.queryString
        ? defaultOrderBy.field
        : field;
    const opt =
      orderByOptions.find((o) => o.field === effectiveField) ?? defaultOrderBy;
    const nextOrder = { field: opt.field, descending: opt.descending };
    setStoredOrderBy(nextOrder);
    setRefreshNonce(0);
    updateControls((prev) => ({
      ...prev,
      orderBy: nextOrder,
      page: 1,
    }));
  };

  const handleToggleDirection = () => {
    const nextOrder = {
      field: controls.orderBy.field,
      descending: !controls.orderBy.descending,
    };
    setStoredOrderBy(nextOrder);
    setRefreshNonce(0);
    updateControls((prev) => ({
      ...prev,
      orderBy: nextOrder,
      page: 1,
    }));
  };

  const handleRefresh = () => {
    setRefreshNonce((n) => n + 1);
  };

  const handleToggleHash = (infoHash: string) => {
    setSelectedHashes((prev) => {
      const next = new Set(prev);
      if (next.has(infoHash)) {
        next.delete(infoHash);
      } else {
        next.add(infoHash);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    const allSelected =
      items.length > 0 &&
      items.every((i) => activeSelectedHashes.has(i.infoHash));
    if (allSelected) {
      setSelectedHashes(new Set());
    } else {
      setSelectedHashes(new Set(items.map((i) => i.infoHash)));
    }
  };

  const handleSelectTorrent = (infoHash?: string, tab?: TorrentTab) => {
    updateControls((prev) => ({
      ...prev,
      selectedTorrent: infoHash ? { infoHash, tab } : undefined,
    }));
  };

  const visibleOrderOptions = orderByOptions.filter(
    (opt) => opt.field !== "relevance" || Boolean(controls.queryString),
  );

  const sidebarProps = {
    controls,
    aggregations: searchQuery.data?.aggregations,
    seenContentTypes,
    savedSearches: savedSearchesQuery.data ?? [],
    activeSavedSearchId,
    isAdmin: auth.isAdmin,
    onSelectContentType: handleSelectContentType,
    onToggleFacetOpen: handleToggleFacetOpen,
    onToggleFacetValue: handleToggleFacetValue,
    onChangeSizeRange: (sizeRange?: { min?: number; max?: number }) => {
      setRefreshNonce(0);
      updateControls((prev) => ({ ...prev, sizeRange, page: 1 }));
    },
    onChangeSeedersRange: (seedersRange?: { min?: number; max?: number }) => {
      setRefreshNonce(0);
      updateControls((prev) => ({ ...prev, seedersRange, page: 1 }));
    },
    onChangePublishedRange: (publishedRange?: {
      preset?: "24h" | "7d" | "30d" | "90d" | "1y";
      from?: string;
      to?: string;
    }) => {
      setRefreshNonce(0);
      updateControls((prev) => ({ ...prev, publishedRange, page: 1 }));
    },
    onApplySavedSearch: (saved: generated.SavedSearchFieldsFragment) => {
      setActiveSavedSearchId(saved.id);
      setRefreshNonce(0);
      const next = savedSearchToControls(saved, controls.limit);
      setQueryInput(next.queryString ?? "");
      updateControls(() => next);
      setMobileSidebarOpen(false);
    },
    onCreateSavedSearch: () =>
      setSavedDialogState({ open: true, mode: "create" }),
    onEditSavedSearch: (saved: generated.SavedSearchFieldsFragment) =>
      setSavedDialogState({ open: true, mode: "edit", savedSearch: saved }),
    onDeleteSavedSearch: (id: string) => deleteSavedSearchMutation.mutate(id),
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      {/* Desktop Sidebar */}
      {sidebarOpen ? (
        <aside className="hidden w-64 shrink-0 border-r bg-card/40 p-3 lg:block">
          <TorrentsSidebar {...sidebarProps} />
        </aside>
      ) : null}

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 overflow-y-auto border-r bg-background p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">
                {t("routes.torrents")}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileSidebarOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <TorrentsSidebar {...sidebarProps} />
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="min-w-0 flex-1 space-y-3 p-3 sm:p-5">
        {/* Search & Ordering Bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 shadow-xs">
          {/* Drawer toggle */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="hidden lg:inline-flex"
            onClick={() => setSidebarOpen((o) => !o)}
            title={t("torrents.toggle_drawer")}
            aria-label={t("torrents.toggle_drawer")}
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileSidebarOpen(true)}
            title={t("torrents.toggle_drawer")}
            aria-label={t("torrents.toggle_drawer")}
          >
            <PanelLeft className="h-4 w-4" />
          </Button>

          {/* Search Input */}
          <form
            onSubmit={handleSearchFormSubmit}
            className="relative flex min-w-[200px] flex-1 items-center"
          >
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={t("torrents.search")}
              className="pl-9 pr-8"
            />
            {queryInput ? (
              <button
                type="button"
                onClick={() => {
                  setQueryInput("");
                  submitQuery(null);
                }}
                aria-label={t("torrents.clear_search")}
                title={t("torrents.clear_search")}
                className="absolute right-2 rounded-xs p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </form>

          {/* Scope selector */}
          <Select
            value={controls.searchScope ?? "all"}
            onValueChange={(v) => {
              const scope = v as generated.TorrentContentSearchScope;
              setRefreshNonce(0);
              updateControls((prev) => ({
                ...prev,
                searchScope: scope === "all" ? undefined : scope,
                page: 1,
              }));
            }}
          >
            <SelectTrigger
              className="w-36"
              aria-label={t("torrents.search_scope")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {searchScopeOptions.map((scope) => (
                <SelectItem key={scope} value={scope}>
                  {t(`torrents.search_scopes.${scope}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Partial match */}
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1.5 px-1">
                <Checkbox
                  id="partial-match-toggle"
                  checked={Boolean(controls.partialMatch)}
                  onCheckedChange={(checked) => {
                    setRefreshNonce(0);
                    updateControls((prev) => ({
                      ...prev,
                      partialMatch: checked ? true : undefined,
                      page: 1,
                    }));
                  }}
                />
                <Label
                  htmlFor="partial-match-toggle"
                  className="cursor-pointer whitespace-nowrap text-xs"
                >
                  {t("torrents.partial_match")}
                </Label>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              {t("torrents.partial_match_tooltip")}
            </TooltipContent>
          </Tooltip>

          {/* Order By */}
          <div className="flex items-center gap-1">
            <Select
              value={controls.orderBy.field}
              onValueChange={(v) =>
                handleSelectOrderBy(v as generated.TorrentContentOrderByField)
              }
            >
              <SelectTrigger
                className="w-40"
                aria-label={t("torrents.order_by")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {visibleOrderOptions.map((opt) => (
                  <SelectItem key={opt.field} value={opt.field}>
                    {t(`torrents.ordering.${opt.field}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleToggleDirection}
              title={t("torrents.order_direction_toggle")}
              aria-label={t("torrents.order_direction_toggle")}
            >
              {controls.orderBy.descending ? (
                <ArrowDown className="h-4 w-4" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </Button>
          </div>

          {/* Save search & Refresh */}
          {auth.isAdmin ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() =>
                setSavedDialogState({ open: true, mode: "create" })
              }
              title={t("torrents.saved_searches.save_current")}
              aria-label={t("torrents.saved_searches.save_current")}
            >
              <BookmarkPlus className="h-4 w-4" />
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleRefresh}
            title={t("torrents.refresh")}
            aria-label={t("torrents.refresh")}
          >
            <RefreshCw
              className={`h-4 w-4 ${searchQuery.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        </div>

        {/* Bulk Actions (admin only) */}
        {auth.isAdmin ? (
          <TorrentsBulkActions
            selectedItems={selectedItems}
            searchInput={bulkSearchInput}
            searchKey={bulkSearchKey}
            totalCount={searchQuery.data?.totalCount ?? 0}
            totalCountIsEstimate={
              searchQuery.data?.totalCountIsEstimate ?? false
            }
            hasNextPage={searchQuery.data?.hasNextPage ?? false}
            pageItemCount={items.length}
            onUpdated={handleRefresh}
            onClearSelection={() => setSelectedHashes(new Set())}
          />
        ) : null}

        {/* Results Table */}
        <TorrentsTable
          items={items}
          loading={searchQuery.isFetching}
          isAdmin={auth.isAdmin}
          queryString={controls.queryString}
          selectedHashes={activeSelectedHashes}
          onToggleHash={handleToggleHash}
          onToggleAll={handleToggleAll}
          selectedTorrent={controls.selectedTorrent}
          onSelectTorrent={handleSelectTorrent}
          onUpdated={handleRefresh}
        />

        {/* Paginator */}
        <Paginator
          page={controls.page}
          pageSize={controls.limit}
          pageLength={items.length}
          totalLength={searchQuery.data?.totalCount}
          totalIsEstimate={searchQuery.data?.totalCountIsEstimate ?? false}
          hasNextPage={searchQuery.data?.hasNextPage ?? undefined}
          showLastPage={false}
          onPageChange={({ page, pageSize }) => {
            setRefreshNonce(0);
            updateControls((prev) => ({
              ...prev,
              page,
              limit: pageSize,
            }));
          }}
        />
      </div>

      {/* Save / Edit Saved Search Dialog */}
      <SavedSearchDialog
        open={savedDialogState.open}
        mode={savedDialogState.mode}
        currentControls={controls}
        savedSearch={savedDialogState.savedSearch}
        onOpenChange={(open) =>
          setSavedDialogState((prev) => ({ ...prev, open }))
        }
        onSaved={(saved) => {
          setActiveSavedSearchId(saved.id);
          void queryClient.invalidateQueries({ queryKey: ["savedSearches"] });
        }}
      />
    </div>
  );
}
