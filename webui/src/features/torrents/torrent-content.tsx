import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Files,
  RefreshCw,
  Tag,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/lib/auth/auth-context";
import { formatFilesize, formatTimeAgo } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { copyToClipboard } from "@/lib/utils";
import type { TorrentTab } from "./search-state";
import { TorrentEditTags } from "./torrent-edit-tags";
import { TorrentFilesTable } from "./torrent-files-table";
import { TorrentReprocess } from "./torrent-reprocess";

type TorrentContentProps = {
  torrentContent: generated.TorrentContentFragment;
  showHeading?: boolean;
  showSize?: boolean;
  showPeers?: boolean;
  showPublished?: boolean;
  selectedTab?: TorrentTab;
  onTabChange?: (tab?: TorrentTab) => void;
  onUpdated?: () => void;
};

export function TorrentContent({
  torrentContent,
  showHeading = true,
  showSize = true,
  showPeers = true,
  showPublished = true,
  selectedTab,
  onTabChange,
  onUpdated,
}: TorrentContentProps) {
  const { t, i18n } = useTranslation();
  const auth = useAuth();

  const [localTab, setLocalTab] = useState<TorrentTab | undefined>(selectedTab);
  const [copiedHash, setCopiedHash] = useState(false);
  const [sentClientName, setSentClientName] = useState<string | null>(null);
  const [peerOverride, setPeerOverride] = useState<{
    seeders?: number | null;
    leechers?: number | null;
    peersUpdatedAt?: string | null;
  } | null>(null);

  const activeTab = onTabChange ? selectedTab : localTab;
  const setActiveTab = (next?: TorrentTab) => {
    if (onTabChange) {
      onTabChange(next);
    } else {
      setLocalTab(next);
    }
  };

  const clientsQuery = useQuery({
    queryKey: ["bittorrent", "clients"],
    queryFn: ({ signal }) => api.bittorrentClients(signal),
    enabled: auth.isAdmin,
    staleTime: 60_000,
  });

  const enabledClients = (clientsQuery.data ?? []).filter(
    (c) => c.enabled && c.configured,
  );

  const refreshPeersMutation = useMutation({
    mutationFn: () =>
      api.torrentRefreshPeers({ infoHashes: [torrentContent.infoHash] }),
    onSuccess: (res) => {
      const item = res.items[0];
      if (item?.error) {
        toast.error(item.error);
      } else if (item) {
        setPeerOverride({
          seeders: item.seeders,
          leechers: item.leechers,
          peersUpdatedAt: item.peersUpdatedAt,
        });
        onUpdated?.();
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const sendToClientMutation = useMutation({
    mutationFn: (client: { id: string; name: string }) =>
      api
        .bittorrentSendTorrents({
          clientId: client.id,
          infoHashes: [torrentContent.infoHash],
        })
        .then((res) => ({ res, client })),
    onSuccess: ({ res, client }) => {
      if (res.failed > 0) {
        const firstErr = res.items.find((i) => i.error)?.error;
        toast.error(firstErr ?? t("general.error"));
      } else {
        setSentClientName(client.name);
        toast.success(`${t("torrents.bittorrent.sent_ok")} (${client.name})`);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      api.torrentDelete({ infoHashes: [torrentContent.infoHash] }),
    onSuccess: () => {
      onUpdated?.();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const content = torrentContent.content;
  const posterPath = content?.attributes.find(
    (a) => a.key === "poster_path" && a.source === "tmdb",
  )?.value;

  const genres = (content?.collections ?? [])
    .filter((c) => c.type === "genre")
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b));

  const seeders = peerOverride ? peerOverride.seeders : torrentContent.seeders;
  const leechers = peerOverride
    ? peerOverride.leechers
    : torrentContent.leechers;
  const peersUpdatedAt = peerOverride
    ? peerOverride.peersUpdatedAt
    : torrentContent.peersUpdatedAt;

  const filesCount =
    torrentContent.torrent.filesStatus === "single"
      ? 1
      : torrentContent.torrent.filesCount;

  const handleCopyHash = async () => {
    const ok = await copyToClipboard(torrentContent.infoHash);
    if (ok) {
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1500);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        {posterPath ? (
          <img
            src={`https://image.tmdb.org/t/p/w300${
              posterPath.startsWith("/") ? posterPath : `/${posterPath}`
            }`}
            alt={content?.title ?? t("torrents.poster")}
            className="h-56 w-36 shrink-0 rounded-md object-cover shadow-xs sm:h-64 sm:w-44"
            loading="lazy"
          />
        ) : null}

        <div className="min-w-0 flex-1 space-y-2.5 text-sm">
          {showHeading ? (
            <h3 className="break-words text-base font-semibold">
              <Link
                to="/torrents/permalink/$infoHash"
                params={{ infoHash: torrentContent.infoHash }}
                className="hover:underline"
                title={t("torrents.permalink")}
              >
                {torrentContent.torrent.name}
              </Link>
            </h3>
          ) : null}

          <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {showSize ? (
              <div className="flex items-baseline gap-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("torrents.size")}:
                </dt>
                <dd className="tabular-nums">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        {formatFilesize(
                          torrentContent.torrent.size,
                          i18n.language,
                          2,
                        )}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {formatFilesize(
                        torrentContent.torrent.size,
                        i18n.language,
                        10,
                      )}
                    </TooltipContent>
                  </Tooltip>
                </dd>
              </div>
            ) : null}

            {showPublished ? (
              <div className="flex items-baseline gap-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("torrents.published")}:
                </dt>
                <dd title={torrentContent.publishedAt}>
                  {formatTimeAgo(torrentContent.publishedAt, i18n.language)}
                </dd>
              </div>
            ) : null}

            {showPeers ? (
              <div className="flex flex-wrap items-center gap-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("torrents.s_l")}:
                </dt>
                <dd className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      {seeders ?? "?"}
                    </span>{" "}
                    /{" "}
                    <span className="text-muted-foreground">
                      {leechers ?? "?"}
                    </span>
                  </span>
                  {peersUpdatedAt ? (
                    <span
                      className="text-xs text-muted-foreground"
                      title={t("torrents.peers_updated_tooltip", {
                        timestamp: peersUpdatedAt,
                      })}
                    >
                      (
                      {t("torrents.peers_updated_ago", {
                        timeAgo: formatTimeAgo(peersUpdatedAt, i18n.language),
                      })}
                      )
                    </span>
                  ) : null}
                  {auth.isAdmin ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={refreshPeersMutation.isPending}
                      onClick={() => refreshPeersMutation.mutate()}
                      aria-label={t("torrents.refresh_peers")}
                      title={t("torrents.refresh_peers")}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          refreshPeersMutation.isPending ? "animate-spin" : ""
                        }`}
                      />
                    </Button>
                  ) : null}
                </dd>
              </div>
            ) : null}

            <div className="flex items-center gap-2 sm:col-span-2">
              <dt className="shrink-0 text-muted-foreground">
                {t("torrents.info_hash")}:
              </dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="inline-flex min-w-0 items-center gap-1 rounded px-1 py-0.5 font-mono text-xs hover:bg-muted cursor-pointer"
                  title={t("torrents.copy_to_clipboard")}
                >
                  <span className="truncate">{torrentContent.infoHash}</span>
                  {copiedHash ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                </button>
              </dd>
            </div>

            {torrentContent.torrent.sources.length > 0 ? (
              <div className="flex items-baseline gap-2 sm:col-span-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("facets.torrent_source")}:
                </dt>
                <dd>
                  {torrentContent.torrent.sources.map((s) => s.name).join(", ")}
                </dd>
              </div>
            ) : null}

            {torrentContent.languages && torrentContent.languages.length > 0 ? (
              <div className="flex items-baseline gap-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("torrents.languages")}:
                </dt>
                <dd>
                  {torrentContent.languages
                    .map((l) => {
                      const label = t(`languages.${l.id}`, {
                        defaultValue: l.name,
                      });
                      return l.id === content?.originalLanguage?.id
                        ? `${label} (original)`
                        : label;
                    })
                    .join(", ")}
                </dd>
              </div>
            ) : null}

            {torrentContent.episodes?.label ? (
              <div className="flex items-baseline gap-2">
                <dt className="shrink-0 text-muted-foreground">
                  {t("torrents.episodes")}:
                </dt>
                <dd>{torrentContent.episodes.label}</dd>
              </div>
            ) : null}

            {content ? (
              <>
                <div className="flex items-baseline gap-2 sm:col-span-2">
                  <dt className="shrink-0 text-muted-foreground">
                    {t("torrents.title")}:
                  </dt>
                  <dd className="font-medium">{content.title}</dd>
                </div>

                {content.releaseYear ? (
                  <div className="flex items-baseline gap-2">
                    <dt className="shrink-0 text-muted-foreground">
                      {t("torrents.original_release_date")}:
                    </dt>
                    <dd>{content.releaseDate ?? content.releaseYear}</dd>
                  </div>
                ) : null}

                {genres.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                    <dt className="shrink-0 text-muted-foreground">
                      {t("torrents.genres")}:
                    </dt>
                    <dd className="flex flex-wrap gap-1">
                      {genres.map((g) => (
                        <Badge key={g} variant="outline">
                          {g}
                        </Badge>
                      ))}
                    </dd>
                  </div>
                ) : null}

                {content.voteAverage !== null &&
                content.voteAverage !== undefined ? (
                  <div className="flex items-baseline gap-2">
                    <dt className="shrink-0 text-muted-foreground">
                      {t("torrents.rating")}:
                    </dt>
                    <dd className="tabular-nums">
                      {content.voteAverage.toFixed(1)} / 10
                      {content.voteCount != null
                        ? ` (${t("torrents.votes_count_n", {
                            count: new Intl.NumberFormat(i18n.language).format(
                              content.voteCount,
                            ),
                          })})`
                        : ""}
                    </dd>
                  </div>
                ) : null}

                {content.overview ? (
                  <div className="sm:col-span-2">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {content.overview}
                    </p>
                  </div>
                ) : null}

                {content.externalLinks.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                    <dt className="shrink-0 text-muted-foreground">
                      {t("torrents.external_links")}:
                    </dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      {content.externalLinks.map((link) => (
                        <Button
                          key={`${link.metadataSource.key}-${link.url}`}
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                        >
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span>{link.metadataSource.name}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </Button>
                      ))}
                    </dd>
                  </div>
                ) : null}
              </>
            ) : null}
          </dl>

          {/* Send to BitTorrent client buttons (admin only) */}
          {auth.isAdmin && enabledClients.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {enabledClients.map((client) => (
                <Button
                  key={client.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={sendToClientMutation.isPending}
                  onClick={() =>
                    sendToClientMutation.mutate({
                      id: client.id,
                      name: client.name,
                    })
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {t("torrents.send_to_client")}: {client.name}
                  </span>
                </Button>
              ))}
              {sentClientName ? (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  {t("torrents.bittorrent.sent_ok")} ({sentClientName})
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Action Tabs */}
      <Tabs
        value={activeTab ?? ""}
        onValueChange={(val) =>
          setActiveTab(val ? (val as TorrentTab) : undefined)
        }
      >
        <div className="flex items-center gap-1">
          <TabsList>
            <TabsTrigger value="files">
              <Files className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("torrents.files")}</span>
              {filesCount !== null && filesCount !== undefined ? (
                <span className="text-xs text-muted-foreground">
                  ({filesCount})
                </span>
              ) : null}
            </TabsTrigger>
            {auth.isAdmin ? (
              <>
                <TabsTrigger value="tags">
                  <Tag className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {t("torrents.edit_tags")}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="reprocess">
                  <Wand2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {t("torrents.classification")}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="delete">
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {t("torrents.delete")}
                  </span>
                </TabsTrigger>
              </>
            ) : null}
          </TabsList>
          {activeTab ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setActiveTab(undefined)}
              aria-label={t("general.dismiss")}
            >
              <X className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        <TabsContent value="files">
          <TorrentFilesTable torrent={torrentContent.torrent} />
        </TabsContent>

        {auth.isAdmin ? (
          <>
            <TabsContent value="tags">
              <TorrentEditTags
                torrentContent={torrentContent}
                onUpdated={onUpdated}
              />
            </TabsContent>
            <TabsContent value="reprocess">
              <TorrentReprocess
                infoHashes={[torrentContent.infoHash]}
                onUpdated={onUpdated}
              />
            </TabsContent>
            <TabsContent value="delete">
              <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-4">
                <p className="text-sm font-medium">
                  {t("torrents.delete_are_you_sure")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("torrents.delete_action_cannot_be_undone")}
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t("torrents.delete")}</span>
                </Button>
              </div>
            </TabsContent>
          </>
        ) : null}
      </Tabs>
    </div>
  );
}
