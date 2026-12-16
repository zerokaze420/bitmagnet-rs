import { useState } from "react";
import {
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Disc,
  ExternalLink,
  FileType,
  HardDrive,
  Languages,
  Layers,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Plus,
  Rss,
  Share2,
  Tag,
  Theater,
  Trash2,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { formatIntEstimate } from "@/lib/format";
import type * as generated from "@/lib/graphql/generated";
import { cn, copyToClipboard } from "@/lib/utils";
import { contentTypeList, type ContentTypeKey } from "./content-types";
import { buildFeedUrl } from "./saved-search-utils";
import {
  facetSpecs,
  matchesContentType,
  publishedPresetOptions,
  seederPresets,
  sizePresets,
  sizeUnitMultiplier,
  type ContentTypeSelection,
  type FacetKey,
  type FacetSpec,
  type NumericRangeFilter,
  type PublishedPresetKey,
  type PublishedRangeFilter,
  type SizeUnit,
  type TorrentSearchControls,
} from "./search-state";

const facetIcons: Record<FacetKey, typeof Tag> = {
  torrent_source: Share2,
  torrent_tag: Tag,
  file_type: FileType,
  language: Languages,
  genre: Theater,
  video_resolution: Maximize2,
  video_source: Disc,
};

type AggregationItem = {
  value: string | null;
  label: string;
  count: number;
  isEstimate: boolean;
};

type TorrentsSidebarProps = {
  controls: TorrentSearchControls;
  aggregations?: generated.TorrentContentAggregations;
  seenContentTypes: Set<ContentTypeKey>;
  savedSearches: generated.SavedSearchFieldsFragment[];
  activeSavedSearchId: string | null;
  isAdmin: boolean;
  onSelectContentType: (ct: ContentTypeSelection) => void;
  onToggleFacetOpen: (spec: FacetSpec, open: boolean) => void;
  onToggleFacetValue: (spec: FacetSpec, value: string | null) => void;
  onChangeSizeRange: (range?: NumericRangeFilter) => void;
  onChangeSeedersRange: (range?: NumericRangeFilter) => void;
  onChangePublishedRange: (range?: PublishedRangeFilter) => void;
  onApplySavedSearch: (saved: generated.SavedSearchFieldsFragment) => void;
  onCreateSavedSearch: () => void;
  onEditSavedSearch: (saved: generated.SavedSearchFieldsFragment) => void;
  onDeleteSavedSearch: (id: string) => void;
};

function parseNonNegativeFloat(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return num;
}

function formatByteInput(bytes: number | undefined, unit: SizeUnit): string {
  if (bytes === undefined) return "";
  const val = bytes / sizeUnitMultiplier[unit];
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

export function TorrentsSidebar({
  controls,
  aggregations,
  seenContentTypes,
  savedSearches,
  activeSavedSearchId,
  isAdmin,
  onSelectContentType,
  onToggleFacetOpen,
  onToggleFacetValue,
  onChangeSizeRange,
  onChangeSeedersRange,
  onChangePublishedRange,
  onApplySavedSearch,
  onCreateSavedSearch,
  onEditSavedSearch,
  onDeleteSavedSearch,
}: TorrentsSidebarProps) {
  const { t, i18n } = useTranslation();

  const [savedOpenOverride, setSavedOpenOverride] = useState<boolean | null>(
    null,
  );
  const savedOpen = savedOpenOverride ?? savedSearches.length > 0;
  const setSavedOpen = (open: boolean) => setSavedOpenOverride(open);
  const [copiedFeedId, setCopiedFeedId] = useState<string | null>(null);

  const [sizeOpenOverride, setSizeOpenOverride] = useState<boolean | null>(
    null,
  );
  const sizeOpen = sizeOpenOverride ?? Boolean(controls.sizeRange);
  const setSizeOpen = (open: boolean) => setSizeOpenOverride(open);
  const [sizeUnit, setSizeUnit] = useState<SizeUnit>("GB");
  const sizeKey = `${controls.sizeRange?.min ?? ""}:${controls.sizeRange?.max ?? ""}:${sizeUnit}`;
  const [sizeDraft, setSizeDraft] = useState<{
    key: string;
    min: string;
    max: string;
  } | null>(null);
  const sizeMinInput =
    sizeDraft?.key === sizeKey
      ? sizeDraft.min
      : formatByteInput(controls.sizeRange?.min, sizeUnit);
  const sizeMaxInput =
    sizeDraft?.key === sizeKey
      ? sizeDraft.max
      : formatByteInput(controls.sizeRange?.max, sizeUnit);
  const setSizeMinInput = (min: string) =>
    setSizeDraft({ key: sizeKey, min, max: sizeMaxInput });
  const setSizeMaxInput = (max: string) =>
    setSizeDraft({ key: sizeKey, min: sizeMinInput, max });

  const [seedersOpenOverride, setSeedersOpenOverride] = useState<
    boolean | null
  >(null);
  const seedersOpen = seedersOpenOverride ?? Boolean(controls.seedersRange);
  const setSeedersOpen = (open: boolean) => setSeedersOpenOverride(open);
  const seedersKey = `${controls.seedersRange?.min ?? ""}:${controls.seedersRange?.max ?? ""}`;
  const [seedersDraft, setSeedersDraft] = useState<{
    key: string;
    min: string;
    max: string;
  } | null>(null);
  const seedersMinInput =
    seedersDraft?.key === seedersKey
      ? seedersDraft.min
      : controls.seedersRange?.min !== undefined
        ? String(controls.seedersRange.min)
        : "";
  const seedersMaxInput =
    seedersDraft?.key === seedersKey
      ? seedersDraft.max
      : controls.seedersRange?.max !== undefined
        ? String(controls.seedersRange.max)
        : "";
  const setSeedersMinInput = (min: string) =>
    setSeedersDraft({ key: seedersKey, min, max: seedersMaxInput });
  const setSeedersMaxInput = (max: string) =>
    setSeedersDraft({ key: seedersKey, min: seedersMinInput, max });

  const [publishedOpenOverride, setPublishedOpenOverride] = useState<
    boolean | null
  >(null);
  const publishedOpen =
    publishedOpenOverride ?? Boolean(controls.publishedRange);
  const setPublishedOpen = (open: boolean) => setPublishedOpenOverride(open);
  const publishedKey = `${controls.publishedRange?.preset ?? ""}:${controls.publishedRange?.from ?? ""}:${controls.publishedRange?.to ?? ""}`;
  const [publishedDraft, setPublishedDraft] = useState<{
    key: string;
    from: string;
    to: string;
  } | null>(null);
  const publishedFrom =
    publishedDraft?.key === publishedKey
      ? publishedDraft.from
      : (controls.publishedRange?.from ?? "");
  const publishedTo =
    publishedDraft?.key === publishedKey
      ? publishedDraft.to
      : (controls.publishedRange?.to ?? "");
  const setPublishedFrom = (from: string) =>
    setPublishedDraft({ key: publishedKey, from, to: publishedTo });
  const setPublishedTo = (to: string) =>
    setPublishedDraft({ key: publishedKey, from: publishedFrom, to });

  const contentTypeAggs = aggregations?.contentType ?? [];
  const overallTotal = contentTypeAggs.reduce((acc, a) => acc + a.count, 0);
  const overallIsEstimate = contentTypeAggs.some((a) => a.isEstimate);

  const countForContentType = (key: ContentTypeKey) =>
    contentTypeAggs.find((a) => (a.value ?? "null") === key);

  const getFacetAggregations = (spec: FacetSpec): AggregationItem[] => {
    if (!aggregations) return [];
    const rawList = (() => {
      switch (spec.key) {
        case "torrent_source":
          return aggregations.torrentSource;
        case "torrent_tag":
          return aggregations.torrentTag;
        case "file_type":
          return aggregations.torrentFileType;
        case "language":
          return aggregations.language;
        case "genre":
          return aggregations.genre;
        case "video_resolution":
          return aggregations.videoResolution;
        case "video_source":
          return aggregations.videoSource;
      }
    })();
    if (!rawList) return [];
    return rawList.map((agg) => {
      const value = agg.value ?? null;
      let label = agg.label;
      if (spec.key === "torrent_tag") {
        label = agg.value ?? "?";
      } else if (spec.key === "file_type") {
        label = t(`file_types.${agg.value ?? "unknown"}`, {
          defaultValue: agg.label,
        });
      } else if (spec.key === "language") {
        label = t(`languages.${agg.value}`, { defaultValue: agg.label });
      } else if (spec.key === "video_resolution") {
        label = agg.value ? agg.value.slice(1) : "?";
      } else if (spec.key === "video_source") {
        label = agg.value ?? "?";
      }
      return {
        value,
        label,
        count: agg.count,
        isEstimate: agg.isEstimate,
      };
    });
  };

  const applyCustomSize = () => {
    const minVal = parseNonNegativeFloat(sizeMinInput);
    const maxVal = parseNonNegativeFloat(sizeMaxInput);
    const mult = sizeUnitMultiplier[sizeUnit];
    const min = minVal !== undefined ? Math.round(minVal * mult) : undefined;
    const max = maxVal !== undefined ? Math.round(maxVal * mult) : undefined;
    onChangeSizeRange(
      min !== undefined || max !== undefined ? { min, max } : undefined,
    );
  };

  const applyCustomSeeders = () => {
    const minVal = parseNonNegativeFloat(seedersMinInput);
    const maxVal = parseNonNegativeFloat(seedersMaxInput);
    const min = minVal !== undefined ? Math.floor(minVal) : undefined;
    const max = maxVal !== undefined ? Math.floor(maxVal) : undefined;
    onChangeSeedersRange(
      min !== undefined || max !== undefined ? { min, max } : undefined,
    );
  };

  const applyCustomPublished = () => {
    const from = publishedFrom || undefined;
    const to = publishedTo || undefined;
    onChangePublishedRange(from || to ? { from, to } : undefined);
  };

  const handleCopyFeed = async (saved: generated.SavedSearchFieldsFragment) => {
    const ok = await copyToClipboard(buildFeedUrl(saved.slug));
    if (ok) {
      setCopiedFeedId(saved.id);
      setTimeout(() => setCopiedFeedId(null), 2000);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Saved Searches */}
      <Collapsible open={savedOpen} onOpenChange={setSavedOpen}>
        <div className="flex items-center justify-between">
          <CollapsibleTrigger className="flex flex-1 items-center gap-1.5 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground cursor-pointer">
            <Bookmark className="h-3.5 w-3.5" />
            <span>{t("torrents.saved_searches.title")}</span>
            <ChevronDown
              className={cn(
                "ml-auto h-3.5 w-3.5 transition-transform",
                savedOpen && "rotate-180",
              )}
            />
          </CollapsibleTrigger>
          {isAdmin ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="ml-1"
              onClick={onCreateSavedSearch}
              title={t("torrents.saved_searches.save_current")}
              aria-label={t("torrents.saved_searches.save_current")}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
        <CollapsibleContent className="mt-1 space-y-0.5">
          {savedSearches.length === 0 ? (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {t("torrents.saved_searches.empty")}
            </p>
          ) : (
            savedSearches.map((saved) => {
              const isActive = activeSavedSearchId === saved.id;
              return (
                <div
                  key={saved.id}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
                    isActive
                      ? "bg-primary/10 font-medium text-primary"
                      : "hover:bg-accent",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onApplySavedSearch(saved)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                  >
                    {saved.feedEnabled ? (
                      <Rss className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="truncate">{saved.name}</span>
                  </button>
                  {saved.feedEnabled || isAdmin ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="h-6 w-6 shrink-0"
                          aria-label={t("torrents.saved_searches.actions")}
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {saved.feedEnabled ? (
                          <>
                            <DropdownMenuItem
                              onSelect={() => void handleCopyFeed(saved)}
                            >
                              {copiedFeedId === saved.id ? (
                                <Check className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Copy className="h-4 w-4" />
                              )}
                              <span>
                                {copiedFeedId === saved.id
                                  ? t("torrents.saved_searches.copied")
                                  : t("torrents.saved_searches.copy_feed_url")}
                              </span>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <a
                                href={buildFeedUrl(saved.slug)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="h-4 w-4" />
                                <span>
                                  {t("torrents.saved_searches.open_feed")}
                                </span>
                              </a>
                            </DropdownMenuItem>
                          </>
                        ) : null}
                        {isAdmin ? (
                          <>
                            <DropdownMenuItem
                              onSelect={() => onEditSavedSearch(saved)}
                            >
                              <Pencil className="h-4 w-4" />
                              <span>{t("torrents.saved_searches.edit")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => onDeleteSavedSearch(saved.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>{t("torrents.saved_searches.delete")}</span>
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </div>
              );
            })
          )}
        </CollapsibleContent>
      </Collapsible>

      <Separator />

      {/* Content Types */}
      <div className="space-y-1">
        <div className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("facets.content_type")}
        </div>
        <button
          type="button"
          onClick={() => onSelectContentType(null)}
          className={cn(
            "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
            controls.contentType === null
              ? "bg-primary/10 font-semibold text-primary"
              : "hover:bg-accent",
          )}
        >
          <span className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5" />
            <span>{t("content_types.plural.all")}</span>
          </span>
          {contentTypeAggs.length > 0 ? (
            <span className="tabular-nums text-muted-foreground">
              {formatIntEstimate(
                overallTotal,
                i18n.language,
                overallIsEstimate,
              )}
            </span>
          ) : null}
        </button>

        {contentTypeList
          .filter((ct) => ct.key === "null" || seenContentTypes.has(ct.key))
          .map((ct) => {
            const Icon = ct.icon;
            const agg = countForContentType(ct.key);
            const active = controls.contentType === ct.key;
            return (
              <button
                key={ct.key}
                type="button"
                onClick={() => onSelectContentType(ct.key)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer",
                  active
                    ? "bg-primary/10 font-semibold text-primary"
                    : "hover:bg-accent",
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t(ct.pluralKey)}</span>
                </span>
                {agg ? (
                  <span className="tabular-nums text-muted-foreground">
                    {formatIntEstimate(
                      agg.count,
                      i18n.language,
                      agg.isEstimate,
                    )}
                  </span>
                ) : null}
              </button>
            );
          })}
      </div>

      <Separator />

      {/* Dynamic Facets */}
      <div className="space-y-1">
        {facetSpecs
          .filter((spec) =>
            matchesContentType(controls.contentType, spec.contentTypes),
          )
          .map((spec) => {
            const facetState = controls.facets[spec.field];
            const Icon = facetIcons[spec.key];
            const aggs = getFacetAggregations(spec);
            const hasFilter = Boolean(
              facetState.filter && facetState.filter.length > 0,
            );

            return (
              <Collapsible
                key={spec.key}
                open={facetState.active}
                onOpenChange={(open) => onToggleFacetOpen(spec, open)}
              >
                <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer">
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="flex-1 text-left">{t(spec.i18nKey)}</span>
                  {hasFilter ? (
                    <span className="rounded bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
                      {facetState.filter?.length}
                    </span>
                  ) : null}
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-muted-foreground transition-transform",
                      facetState.active && "rotate-180",
                    )}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-1 px-2 py-1.5">
                  {aggs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t("general.none")}
                    </p>
                  ) : (
                    aggs.map((agg) => {
                      const isChecked = !hasFilter
                        ? true
                        : Boolean(
                            (
                              facetState.filter as Array<string | null>
                            ).includes(agg.value),
                          );
                      return (
                        <label
                          key={agg.value ?? "__null__"}
                          className={cn(
                            "flex items-center justify-between gap-2 text-xs cursor-pointer py-0.5",
                            !hasFilter && "opacity-75",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() =>
                                onToggleFacetValue(spec, agg.value)
                              }
                            />
                            <span className="truncate">{agg.label}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {formatIntEstimate(
                              agg.count,
                              i18n.language,
                              agg.isEstimate,
                            )}
                          </span>
                        </label>
                      );
                    })
                  )}
                </CollapsibleContent>
              </Collapsible>
            );
          })}
      </div>

      <Separator />

      {/* Size Range Filter */}
      <Collapsible open={sizeOpen} onOpenChange={setSizeOpen}>
        <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer">
          <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="flex-1 text-left">{t("torrents.size")}</span>
          {controls.sizeRange ? (
            <span className="h-2 w-2 rounded-full bg-primary" />
          ) : null}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              sizeOpen && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-2 px-2 py-2">
          <div className="flex flex-wrap gap-1">
            {sizePresets.map((preset) => {
              const active =
                controls.sizeRange?.min === preset.range.min &&
                controls.sizeRange?.max === preset.range.max;
              return (
                <Button
                  key={preset.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    onChangeSizeRange(active ? undefined : preset.range)
                  }
                >
                  {t(`torrents.filters.size_presets.${preset.key}`)}
                </Button>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Input
              type="number"
              min={0}
              step="any"
              placeholder={t("torrents.filters.min")}
              value={sizeMinInput}
              onChange={(e) => setSizeMinInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCustomSize();
              }}
              className="h-7 px-2 text-xs"
            />
            <Input
              type="number"
              min={0}
              step="any"
              placeholder={t("torrents.filters.max")}
              value={sizeMaxInput}
              onChange={(e) => setSizeMaxInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCustomSize();
              }}
              className="h-7 px-2 text-xs"
            />
            <Select
              value={sizeUnit}
              onValueChange={(v) => setSizeUnit(v as SizeUnit)}
            >
              <SelectTrigger
                className="h-7 px-2 text-xs"
                aria-label={t("torrents.filters.unit")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MB">MB</SelectItem>
                <SelectItem value="GB">GB</SelectItem>
                <SelectItem value="TB">TB</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-7 flex-1 text-xs"
              onClick={applyCustomSize}
            >
              {t("torrents.filters.apply")}
            </Button>
            {controls.sizeRange ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => onChangeSizeRange(undefined)}
              >
                {t("torrents.filters.clear")}
              </Button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Seeders Range Filter */}
      <Collapsible open={seedersOpen} onOpenChange={setSeedersOpen}>
        <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer">
          <Users className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="flex-1 text-left">{t("torrents.seeders")}</span>
          {controls.seedersRange ? (
            <span className="h-2 w-2 rounded-full bg-primary" />
          ) : null}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              seedersOpen && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-2 px-2 py-2">
          <div className="flex flex-wrap gap-1">
            {seederPresets.map((minCount) => {
              const active =
                controls.seedersRange?.min === minCount &&
                controls.seedersRange?.max === undefined;
              return (
                <Button
                  key={minCount}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    onChangeSeedersRange(active ? undefined : { min: minCount })
                  }
                >
                  &ge; {minCount}
                </Button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Input
              type="number"
              min={0}
              placeholder={t("torrents.filters.min")}
              value={seedersMinInput}
              onChange={(e) => setSeedersMinInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCustomSeeders();
              }}
              className="h-7 px-2 text-xs"
            />
            <Input
              type="number"
              min={0}
              placeholder={t("torrents.filters.max")}
              value={seedersMaxInput}
              onChange={(e) => setSeedersMaxInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCustomSeeders();
              }}
              className="h-7 px-2 text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-7 flex-1 text-xs"
              onClick={applyCustomSeeders}
            >
              {t("torrents.filters.apply")}
            </Button>
            {controls.seedersRange ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => onChangeSeedersRange(undefined)}
              >
                {t("torrents.filters.clear")}
              </Button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Published Range Filter */}
      <Collapsible open={publishedOpen} onOpenChange={setPublishedOpen}>
        <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer">
          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="flex-1 text-left">{t("torrents.published")}</span>
          {controls.publishedRange ? (
            <span className="h-2 w-2 rounded-full bg-primary" />
          ) : null}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              publishedOpen && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-2 px-2 py-2">
          <div className="flex flex-wrap gap-1">
            {publishedPresetOptions.map((preset) => {
              const active = controls.publishedRange?.preset === preset.key;
              return (
                <Button
                  key={preset.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-6 px-2 text-[11px]"
                  onClick={() =>
                    onChangePublishedRange(
                      active
                        ? undefined
                        : { preset: preset.key as PublishedPresetKey },
                    )
                  }
                >
                  {t(`torrents.filters.published_presets.${preset.key}`)}
                </Button>
              );
            })}
          </div>
          <div className="space-y-1.5">
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">
                {t("torrents.filters.from")}
              </span>
              <Input
                type="date"
                value={publishedFrom}
                onChange={(e) => setPublishedFrom(e.target.value)}
                className="h-7 px-2 text-xs"
              />
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">
                {t("torrents.filters.to")}
              </span>
              <Input
                type="date"
                value={publishedTo}
                onChange={(e) => setPublishedTo(e.target.value)}
                className="h-7 px-2 text-xs"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-7 flex-1 text-xs"
              onClick={applyCustomPublished}
            >
              {t("torrents.filters.apply")}
            </Button>
            {controls.publishedRange ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => onChangePublishedRange(undefined)}
              >
                {t("torrents.filters.clear")}
              </Button>
            ) : null}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
