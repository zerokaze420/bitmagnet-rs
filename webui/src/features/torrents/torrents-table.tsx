import { Fragment, useCallback, useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { FileText, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { MagnetIcon } from "@/components/icons/magnet-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ProgressBar } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatFilesize, formatTimeAgo } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { cn } from "@/lib/utils";
import { getContentTypeInfo } from "./content-types";
import { getHighlightSegments } from "./highlight-match";
import type { TorrentSelection, TorrentTab } from "./search-state";
import { TorrentChips } from "./torrent-chips";
import { TorrentContent } from "./torrent-content";

type ColumnMeta = {
  className?: string;
};

type PeerOverride = {
  seeders?: number | null;
  leechers?: number | null;
  peersUpdatedAt?: string | null;
};

type TorrentsTableProps = {
  items: generated.TorrentContentFragment[];
  loading: boolean;
  isAdmin: boolean;
  queryString?: string;
  selectedHashes: Set<string>;
  onToggleHash: (infoHash: string) => void;
  onToggleAll: () => void;
  selectedTorrent?: TorrentSelection;
  onSelectTorrent: (infoHash?: string, tab?: TorrentTab) => void;
  onUpdated: () => void;
};

export function TorrentsTable({
  items,
  loading,
  isAdmin,
  queryString,
  selectedHashes,
  onToggleHash,
  onToggleAll,
  selectedTorrent,
  onSelectTorrent,
  onUpdated,
}: TorrentsTableProps) {
  const { t, i18n } = useTranslation();
  const [peerOverrideState, setPeerOverrideState] = useState<{
    itemsRef: generated.TorrentContentFragment[];
    map: Record<string, PeerOverride>;
  }>({ itemsRef: items, map: {} });
  const peerOverrides = useMemo(
    () => (peerOverrideState.itemsRef === items ? peerOverrideState.map : {}),
    [peerOverrideState, items],
  );
  const [refreshingPeers, setRefreshingPeers] = useState<Set<string>>(
    () => new Set(),
  );

  const allSelected =
    items.length > 0 && items.every((i) => selectedHashes.has(i.infoHash));
  const someSelected =
    !allSelected && items.some((i) => selectedHashes.has(i.infoHash));

  const handleRefreshPeers = useCallback(
    async (infoHash: string) => {
      setRefreshingPeers((prev) => new Set(prev).add(infoHash));
      try {
        const res = await api.torrentRefreshPeers({ infoHashes: [infoHash] });
        const item = res.items[0];
        if (item?.error) {
          toast.error(item.error);
        } else if (item) {
          setPeerOverrideState((prev) => ({
            itemsRef: items,
            map: {
              ...(prev.itemsRef === items ? prev.map : {}),
              [infoHash]: {
                seeders: item.seeders,
                leechers: item.leechers,
                peersUpdatedAt: item.peersUpdatedAt,
              },
            },
          }));
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err));
      } finally {
        setRefreshingPeers((prev) => {
          const next = new Set(prev);
          next.delete(infoHash);
          return next;
        });
      }
    },
    [items],
  );

  const columns = useMemo<ColumnDef<generated.TorrentContentFragment>[]>(() => {
    const cols: ColumnDef<generated.TorrentContentFragment>[] = [];

    if (isAdmin) {
      cols.push({
        id: "select",
        header: () => {
          const selectLabel = allSelected
            ? t("torrents.deselect_all")
            : t("torrents.select_all");
          return (
            <Checkbox
              checked={
                allSelected ? true : someSelected ? "indeterminate" : false
              }
              onCheckedChange={onToggleAll}
              aria-label={selectLabel}
              title={selectLabel}
            />
          );
        },
        cell: ({ row }) => {
          const hash = row.original.infoHash;
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={selectedHashes.has(hash)}
                onCheckedChange={() => onToggleHash(hash)}
                aria-label={`Select ${row.original.title}`}
              />
            </div>
          );
        },
        meta: { className: "w-10" },
      });
    }

    cols.push(
      {
        id: "summary",
        header: () => t("torrents.summary"),
        cell: ({ row }) => {
          const item = row.original;
          const ctInfo = getContentTypeInfo(item.contentType);
          const Icon = ctInfo.icon;
          const matchedFiles = item.matchedFiles ?? [];
          const matchedFilesCount = item.matchedFilesCount ?? 0;

          return (
            <div className="min-w-0 space-y-1">
              <div className="flex items-start gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="mt-0.5 shrink-0 text-muted-foreground">
                      <Icon className="h-4 w-4" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t(ctInfo.singularKey)}</TooltipContent>
                </Tooltip>
                <div className="min-w-0 flex-1">
                  <div className="break-words font-medium leading-snug text-foreground">
                    {item.title}
                  </div>
                  {item.title !== item.torrent.name ? (
                    <p className="mt-0.5 break-all text-xs text-muted-foreground">
                      {item.torrent.name}
                    </p>
                  ) : null}
                  <TorrentChips torrentContent={item} />
                </div>
              </div>

              {matchedFiles.length > 0 ? (
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTorrent(item.infoHash, "files");
                  }}
                  className="ml-6 space-y-1 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs hover:bg-muted/70 cursor-pointer"
                >
                  {matchedFiles.map((file) => {
                    const segments = getHighlightSegments(
                      file.path,
                      queryString,
                    );
                    return (
                      <div
                        key={`${file.index}-${file.path}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-mono">
                          <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="truncate">
                            {segments.map((seg, idx) =>
                              seg.matched ? (
                                <mark key={idx} className="match-highlight">
                                  {seg.text}
                                </mark>
                              ) : (
                                <Fragment key={idx}>{seg.text}</Fragment>
                              ),
                            )}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatFilesize(file.size, i18n.language, 2)}
                        </span>
                      </div>
                    );
                  })}
                  {matchedFilesCount > matchedFiles.length ? (
                    <div className="text-[11px] text-muted-foreground">
                      {t("torrents.matched_files_more", {
                        count: matchedFilesCount - matchedFiles.length,
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "size",
        header: () => (
          <span className="block text-right">{t("torrents.size")}</span>
        ),
        cell: ({ row }) => {
          const size = row.original.torrent.size;
          return (
            <div className="whitespace-nowrap text-right text-xs tabular-nums">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>{formatFilesize(size, i18n.language, 2)}</span>
                </TooltipTrigger>
                <TooltipContent>
                  {formatFilesize(size, i18n.language, 10)}
                </TooltipContent>
              </Tooltip>
            </div>
          );
        },
        meta: { className: "w-24" },
      },
      {
        id: "publishedAt",
        header: () => t("torrents.published"),
        cell: ({ row }) => {
          const publishedAt = row.original.publishedAt;
          return (
            <div
              className="whitespace-nowrap text-xs text-muted-foreground"
              title={publishedAt}
            >
              {formatTimeAgo(publishedAt, i18n.language)}
            </div>
          );
        },
        meta: { className: "hidden md:table-cell w-36" },
      },
      {
        id: "peers",
        header: () => (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-help underline decoration-dotted underline-offset-4">
                {t("torrents.s_l")}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {t("torrents.seeders")} / {t("torrents.leechers")}
            </TooltipContent>
          </Tooltip>
        ),
        cell: ({ row }) => {
          const item = row.original;
          const override = peerOverrides[item.infoHash];
          const seeders = override ? override.seeders : item.seeders;
          const leechers = override ? override.leechers : item.leechers;
          const peersUpdatedAt = override
            ? override.peersUpdatedAt
            : item.peersUpdatedAt;
          const isRefreshing = refreshingPeers.has(item.infoHash);

          return (
            <div
              className="flex items-center gap-1.5 whitespace-nowrap text-xs tabular-nums"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <div>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {seeders ?? "?"}
                  </span>{" "}
                  /{" "}
                  <span className="text-muted-foreground">
                    {leechers ?? "?"}
                  </span>
                </div>
                {peersUpdatedAt ? (
                  <div
                    className="text-[11px] text-muted-foreground"
                    title={t("torrents.peers_updated_tooltip", {
                      timestamp: peersUpdatedAt,
                    })}
                  >
                    {formatTimeAgo(peersUpdatedAt, i18n.language)}
                  </div>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={isRefreshing}
                onClick={() => void handleRefreshPeers(item.infoHash)}
                aria-label={t("torrents.refresh_peers")}
                title={t("torrents.refresh_peers")}
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
                />
              </Button>
            </div>
          );
        },
        meta: { className: "hidden md:table-cell w-36" },
      },
      {
        id: "magnet",
        header: () => <span className="sr-only">{t("torrents.magnet")}</span>,
        cell: ({ row }) => (
          <div onClick={(e) => e.stopPropagation()}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon-sm">
                  <a
                    href={row.original.torrent.magnetUri}
                    aria-label={t("torrents.magnet")}
                  >
                    <MagnetIcon className="h-4 w-4 text-primary" />
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("torrents.magnet")}</TooltipContent>
            </Tooltip>
          </div>
        ),
        meta: { className: "w-12 text-right" },
      },
    );

    return cols;
  }, [
    isAdmin,
    allSelected,
    someSelected,
    onToggleAll,
    selectedHashes,
    onToggleHash,
    queryString,
    i18n.language,
    peerOverrides,
    refreshingPeers,
    handleRefreshPeers,
    onSelectTorrent,
    t,
  ]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.infoHash,
  });

  const colCount = table.getAllColumns().length;

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <ProgressBar loading={loading} />
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id} className="hover:bg-transparent">
              {hg.headers.map((header) => {
                const meta = header.column.columnDef.meta as
                  ColumnMeta | undefined;
                return (
                  <TableHead key={header.id} className={meta?.className}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={colCount}
                className="h-24 text-center text-sm text-muted-foreground"
              >
                {loading ? "" : t("general.none")}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => {
              const item = row.original;
              const isExpanded = selectedTorrent?.infoHash === item.infoHash;

              return (
                <Fragment key={row.id}>
                  <TableRow
                    data-state={
                      selectedHashes.has(item.infoHash) ? "selected" : undefined
                    }
                    className={cn(
                      "cursor-pointer",
                      isExpanded && "bg-muted/50",
                    )}
                    onClick={() => {
                      if (isExpanded) {
                        onSelectTorrent(undefined);
                      } else {
                        onSelectTorrent(item.infoHash, selectedTorrent?.tab);
                      }
                    }}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as
                        ColumnMeta | undefined;
                      return (
                        <TableCell key={cell.id} className={meta?.className}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                  {isExpanded ? (
                    <TableRow className="bg-muted/20 hover:bg-muted/20">
                      <TableCell colSpan={colCount} className="p-4">
                        <TorrentContent
                          torrentContent={item}
                          showHeading
                          showSize={false}
                          showPublished
                          showPeers
                          selectedTab={selectedTorrent?.tab}
                          onTabChange={(tab) =>
                            onSelectTorrent(item.infoHash, tab)
                          }
                          onUpdated={onUpdated}
                        />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
