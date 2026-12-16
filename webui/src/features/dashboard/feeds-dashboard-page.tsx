import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw, Rss, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth/auth-context";
import { formatTimeAgo } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";

const feedContentTypeOptions: Array<"" | generated.ContentType> = [
  "",
  "movie",
  "tv_show",
  "music",
  "ebook",
  "comic",
  "audiobook",
  "game",
  "software",
  "xxx",
];

function parseHeadersInput(raw: string): generated.RssFeedHeaderInput[] {
  const result: generated.RssFeedHeaderInput[] = [];
  for (const line of raw.split("\n")) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key) {
      result.push({ key, value });
    }
  }
  return result;
}

export function FeedsDashboardPage() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const queryClient = useQueryClient();

  useDocumentTitle([t("routes.feeds"), t("routes.dashboard")]);

  // RSS Feed form state
  const [editingFeedId, setEditingFeedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [sourceKey, setSourceKey] = useState("");
  const [pollInterval, setPollInterval] = useState("900");
  const [defaultContentType, setDefaultContentType] = useState<
    "" | generated.ContentType
  >("");
  const [defaultTags, setDefaultTags] = useState("");
  const [headersRaw, setHeadersRaw] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [fetchMetadata, setFetchMetadata] = useState(true);
  const [clearHeaders, setClearHeaders] = useState(false);

  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedStatus, setFeedStatus] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    itemsFound: number;
    sampleTitles: string[];
    error?: string | null;
  } | null>(null);
  const [pollingFeedId, setPollingFeedId] = useState<string | null>(null);

  // Prowlarr state
  const [prowlarrError, setProwlarrError] = useState<string | null>(null);
  const [prowlarrMessage, setProwlarrMessage] = useState<
    "started" | "already_running" | null
  >(null);

  // BitTorrent test results
  const [clientTestResults, setClientTestResults] = useState<
    Record<string, { ok: boolean; version: string; error: string }>
  >({});

  const feedsQuery = useQuery({
    queryKey: ["rssFeeds"],
    queryFn: ({ signal }) => api.rssFeedList(signal),
    enabled: auth.isAdmin,
  });

  const prowlarrQuery = useQuery({
    queryKey: ["prowlarrStatus"],
    queryFn: ({ signal }) => api.prowlarrStatus(signal),
    enabled: auth.isAdmin,
    refetchInterval: (q) => (q.state.data?.syncing ? 3000 : false),
  });

  const bittorrentQuery = useQuery({
    queryKey: ["bittorrent", "clients"],
    queryFn: ({ signal }) => api.bittorrentClients(signal),
    enabled: auth.isAdmin,
  });

  const resetForm = () => {
    setEditingFeedId(null);
    setName("");
    setUrl("");
    setSourceKey("");
    setPollInterval("900");
    setDefaultContentType("");
    setDefaultTags("");
    setHeadersRaw("");
    setEnabled(true);
    setFetchMetadata(true);
    setClearHeaders(false);
    setTestResult(null);
  };

  const startEdit = (feed: generated.RssFeedFieldsFragment) => {
    setEditingFeedId(feed.id);
    setName(feed.name);
    setUrl(feed.url);
    setSourceKey(feed.sourceKey);
    setPollInterval(String(feed.pollIntervalSeconds));
    setDefaultContentType(
      (feed.defaultContentType as generated.ContentType | null) ?? "",
    );
    setDefaultTags(feed.defaultTags.join(", "));
    setHeadersRaw("");
    setEnabled(feed.enabled);
    setFetchMetadata(feed.fetchMetadata);
    setClearHeaders(false);
    setTestResult(null);
    setFeedError(null);
    setFeedStatus(null);
  };

  const saveFeedMutation = useMutation({
    mutationFn: async () => {
      const tags = defaultTags
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const headers = parseHeadersInput(headersRaw);
      const intervalNum = Number(pollInterval);

      if (editingFeedId) {
        return api.rssFeedUpdate({
          id: editingFeedId,
          name: name.trim(),
          url: url.trim(),
          sourceKey: sourceKey.trim() || undefined,
          enabled,
          pollIntervalSeconds: intervalNum,
          fetchMetadata,
          defaultContentType: defaultContentType || undefined,
          clearContentType: !defaultContentType,
          defaultTags: tags,
          clearHeaders: clearHeaders || undefined,
          headers: !clearHeaders && headers.length > 0 ? headers : undefined,
        });
      }
      return api.rssFeedCreate({
        name: name.trim(),
        url: url.trim(),
        sourceKey: sourceKey.trim() || undefined,
        enabled,
        pollIntervalSeconds: intervalNum,
        fetchMetadata,
        defaultContentType: defaultContentType || undefined,
        defaultTags: tags,
        headers: headers.length > 0 ? headers : undefined,
      });
    },
    onSuccess: () => {
      setFeedError(null);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["rssFeeds"] });
    },
    onError: (err) => {
      setFeedError(err instanceof Error ? err.message : String(err));
    },
  });

  const testUrlMutation = useMutation({
    mutationFn: () => {
      const headers = parseHeadersInput(headersRaw);
      return api.rssFeedTestUrl({
        url: url.trim(),
        headers: headers.length > 0 ? headers : undefined,
      });
    },
    onSuccess: (res) => {
      setTestResult(res);
    },
    onError: (err) => {
      setTestResult({
        ok: false,
        itemsFound: 0,
        sampleTitles: [],
        error: err instanceof Error ? err.message : String(err),
      });
    },
  });

  const pollNowMutation = useMutation({
    mutationFn: (id: string) => {
      setPollingFeedId(id);
      return api.rssFeedPollNow(id);
    },
    onSuccess: (res) => {
      if (res.error) {
        setFeedError(res.error);
        setFeedStatus(null);
      } else {
        setFeedError(null);
        setFeedStatus(`${res.feed.name}: ${res.imported}/${res.itemsFound}`);
      }
      void queryClient.invalidateQueries({ queryKey: ["rssFeeds"] });
    },
    onError: (err) => {
      setFeedError(err instanceof Error ? err.message : String(err));
    },
    onSettled: () => setPollingFeedId(null),
  });

  const toggleFeedMutation = useMutation({
    mutationFn: (feed: generated.RssFeedFieldsFragment) =>
      api.rssFeedUpdate({ id: feed.id, enabled: !feed.enabled }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["rssFeeds"] });
    },
    onError: (err) => {
      setFeedError(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteFeedMutation = useMutation({
    mutationFn: (id: string) => api.rssFeedDelete(id),
    onSuccess: (_, id) => {
      if (editingFeedId === id) resetForm();
      void queryClient.invalidateQueries({ queryKey: ["rssFeeds"] });
    },
    onError: (err) => {
      setFeedError(err instanceof Error ? err.message : String(err));
    },
  });

  const prowlarrSyncMutation = useMutation({
    mutationFn: (indexerId?: number) => api.prowlarrSyncNow(indexerId),
    onSuccess: (res) => {
      if (res.errors.length > 0) {
        setProwlarrError(res.errors.join("; "));
        setProwlarrMessage(null);
      } else if (res.started || res.alreadyRunning) {
        setProwlarrError(null);
        setProwlarrMessage(res.alreadyRunning ? "already_running" : "started");
      }
      void queryClient.invalidateQueries({ queryKey: ["prowlarrStatus"] });
    },
    onError: (err) => {
      setProwlarrError(err instanceof Error ? err.message : String(err));
    },
  });

  const testClientMutation = useMutation({
    mutationFn: (clientId: string) =>
      api.bittorrentTestClient(clientId).then((res) => ({ clientId, res })),
    onSuccess: ({ clientId, res }) => {
      setClientTestResults((prev) => ({
        ...prev,
        [clientId]: {
          ok: res.ok,
          version: res.version ?? "",
          error: res.error ?? "",
        },
      }));
    },
    onError: (err, clientId) => {
      setClientTestResults((prev) => ({
        ...prev,
        [clientId]: {
          ok: false,
          version: "",
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    },
  });

  if (!auth.isAdmin) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">
            {t("auth.admin_required")}
          </p>
        </CardContent>
      </Card>
    );
  }

  const parsedInterval = Number(pollInterval);
  const canSubmitFeed =
    !saveFeedMutation.isPending &&
    name.trim().length > 0 &&
    name.trim().length <= 120 &&
    url.trim().length > 0 &&
    Number.isFinite(parsedInterval) &&
    parsedInterval >= 60 &&
    parsedInterval <= 604800;

  const handleFeedSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitFeed) return;
    saveFeedMutation.mutate();
  };

  const feeds = feedsQuery.data ?? [];
  const prowlarr = prowlarrQuery.data;
  const bittorrentClients = bittorrentQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* RSS Feeds */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rss className="h-4 w-4 text-primary" />
            <span>{t("dashboard.feeds.title")}</span>
          </CardTitle>
          <CardDescription>{t("dashboard.feeds.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {feedError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {feedError}
            </p>
          ) : null}
          {feedStatus ? (
            <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
              {feedStatus}
            </p>
          ) : null}

          {feeds.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("dashboard.feeds.empty")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dashboard.feeds.name")}</TableHead>
                  <TableHead>{t("dashboard.feeds.source_key")}</TableHead>
                  <TableHead>{t("dashboard.feeds.interval")}</TableHead>
                  <TableHead>{t("dashboard.feeds.status")}</TableHead>
                  <TableHead>{t("dashboard.feeds.imported")}</TableHead>
                  <TableHead className="text-right">
                    {t("dashboard.feeds.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feeds.map((feed) => (
                  <TableRow key={feed.id}>
                    <TableCell>
                      <div className="font-medium">{feed.name}</div>
                      <div className="max-w-xs truncate font-mono text-xs text-muted-foreground">
                        {feed.url}
                      </div>
                      {feed.hasHeaders ? (
                        <div className="text-xs text-muted-foreground">
                          {t("dashboard.feeds.headers_configured")}:{" "}
                          {feed.headerKeys.join(", ")}
                        </div>
                      ) : null}
                      {feed.lastError ? (
                        <div className="text-xs text-destructive">
                          {feed.lastError}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {feed.sourceKey}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {feed.pollIntervalSeconds}s
                    </TableCell>
                    <TableCell>
                      <Badge variant={feed.enabled ? "success" : "secondary"}>
                        {feed.enabled
                          ? t("dashboard.feeds.enabled")
                          : t("dashboard.feeds.disabled")}
                      </Badge>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {feed.lastPolledAt
                          ? formatTimeAgo(feed.lastPolledAt, i18n.language)
                          : t("dashboard.feeds.never_polled")}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {feed.totalImported}{" "}
                      <span className="text-muted-foreground">
                        ({feed.lastItemCount})
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pollingFeedId === feed.id}
                          onClick={() => pollNowMutation.mutate(feed.id)}
                        >
                          {t("dashboard.feeds.poll_now")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleFeedMutation.mutate(feed)}
                        >
                          {feed.enabled
                            ? t("dashboard.feeds.disable")
                            : t("dashboard.feeds.enable")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => startEdit(feed)}
                        >
                          {t("dashboard.feeds.edit")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("dashboard.feeds.delete")}
                          onClick={() => deleteFeedMutation.mutate(feed.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {/* Create / Edit Feed Form */}
          <form
            onSubmit={handleFeedSubmit}
            className="space-y-4 rounded-lg border bg-muted/20 p-4"
          >
            <h4 className="text-sm font-semibold">
              {editingFeedId
                ? t("dashboard.feeds.edit_feed")
                : t("dashboard.feeds.add_feed")}
            </h4>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="feed-name">{t("dashboard.feeds.name")}</Label>
                <Input
                  id="feed-name"
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="feed-url">{t("dashboard.feeds.url")}</Label>
                <Input
                  id="feed-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="feed-source-key">
                  {t("dashboard.feeds.source_key")}
                </Label>
                <Input
                  id="feed-source-key"
                  placeholder="rss:my-tracker"
                  value={sourceKey}
                  onChange={(e) => setSourceKey(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="feed-interval">
                  {t("dashboard.feeds.interval_seconds")}
                </Label>
                <Input
                  id="feed-interval"
                  type="number"
                  min={60}
                  max={604800}
                  value={pollInterval}
                  onChange={(e) => setPollInterval(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>{t("dashboard.feeds.default_content_type")}</Label>
                <Select
                  value={defaultContentType || "_auto"}
                  onValueChange={(v) =>
                    setDefaultContentType(
                      v === "_auto" ? "" : (v as generated.ContentType),
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {feedContentTypeOptions.map((ct) => (
                      <SelectItem key={ct || "_auto"} value={ct || "_auto"}>
                        {ct
                          ? t(`content_types.singular.${ct}`)
                          : t("general.auto")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="feed-tags">
                  {t("dashboard.feeds.default_tags")}
                </Label>
                <Input
                  id="feed-tags"
                  value={defaultTags}
                  onChange={(e) => setDefaultTags(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="feed-headers">
                {t("dashboard.feeds.custom_headers")}
              </Label>
              <Textarea
                id="feed-headers"
                rows={3}
                value={headersRaw}
                onChange={(e) => setHeadersRaw(e.target.value)}
              />
              {editingFeedId ? (
                <p className="text-xs text-muted-foreground">
                  {t("dashboard.feeds.headers_edit_hint")}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={enabled}
                  onCheckedChange={(c) => setEnabled(Boolean(c))}
                />
                <span>{t("dashboard.feeds.enabled")}</span>
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={fetchMetadata}
                  onCheckedChange={(c) => setFetchMetadata(Boolean(c))}
                />
                <span>{t("dashboard.feeds.fetch_metadata")}</span>
              </label>
              {editingFeedId ? (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={clearHeaders}
                    onCheckedChange={(c) => setClearHeaders(Boolean(c))}
                  />
                  <span>{t("dashboard.feeds.clear_headers")}</span>
                </label>
              ) : null}
            </div>

            {testResult ? (
              <div
                className={`rounded-md border p-3 text-xs ${
                  testResult.ok
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-destructive/40 bg-destructive/10 text-destructive"
                }`}
              >
                {testResult.ok ? (
                  <div className="space-y-1">
                    <p className="font-medium text-emerald-700 dark:text-emerald-300">
                      {t("dashboard.feeds.test_ok")} ({testResult.itemsFound})
                    </p>
                    {testResult.sampleTitles.length > 0 ? (
                      <ul className="list-disc pl-4 text-muted-foreground">
                        {testResult.sampleTitles.map((title, idx) => (
                          <li key={idx}>{title}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : (
                  <p>{testResult.error}</p>
                )}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={testUrlMutation.isPending || !url.trim()}
                onClick={() => testUrlMutation.mutate()}
              >
                {t("dashboard.feeds.test_url")}
              </Button>
              <Button type="submit" disabled={!canSubmitFeed}>
                {editingFeedId
                  ? t("dashboard.feeds.save_changes")
                  : t("dashboard.feeds.create_feed")}
              </Button>
              {editingFeedId ? (
                <Button type="button" variant="ghost" onClick={resetForm}>
                  {t("dashboard.feeds.cancel")}
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Prowlarr Crawler */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{t("dashboard.prowlarr.title")}</CardTitle>
            <CardDescription>
              {t("dashboard.prowlarr.subtitle")}
            </CardDescription>
          </div>
          {prowlarr?.configured ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={prowlarr.syncing || prowlarrSyncMutation.isPending}
              onClick={() => prowlarrSyncMutation.mutate(undefined)}
            >
              <RefreshCw
                className={`h-4 w-4 ${prowlarr.syncing ? "animate-spin" : ""}`}
              />
              <span>{t("dashboard.prowlarr.sync_all")}</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {prowlarr ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant={prowlarr.enabled ? "success" : "secondary"}>
                {prowlarr.enabled
                  ? t("dashboard.feeds.enabled")
                  : t("dashboard.feeds.disabled")}
              </Badge>
              <span className="text-muted-foreground">
                {prowlarr.configured
                  ? `${prowlarr.url} (${prowlarr.pollIntervalSeconds}s)`
                  : t("dashboard.prowlarr.not_configured")}
              </span>
            </div>
          ) : null}

          {prowlarrError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {prowlarrError}
            </p>
          ) : null}
          {prowlarrMessage ? (
            <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
              {prowlarrMessage === "already_running"
                ? t("dashboard.prowlarr.sync_in_progress")
                : t("dashboard.prowlarr.sync_started")}
            </p>
          ) : null}

          {prowlarr && prowlarr.indexers.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dashboard.prowlarr.indexer")}</TableHead>
                  <TableHead>{t("dashboard.feeds.status")}</TableHead>
                  <TableHead>{t("dashboard.feeds.imported")}</TableHead>
                  <TableHead className="text-right">
                    {t("dashboard.feeds.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prowlarr.indexers.map((idx) => (
                  <TableRow key={idx.indexerId}>
                    <TableCell>
                      <div className="font-medium">{idx.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        prowlarr:{idx.slug}
                      </div>
                      {idx.lastError ? (
                        <div className="text-xs text-destructive">
                          {idx.lastError}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {idx.lastSyncedAt
                        ? formatTimeAgo(idx.lastSyncedAt, i18n.language)
                        : t("dashboard.feeds.never_polled")}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {idx.totalImported}{" "}
                      <span className="text-muted-foreground">
                        ({idx.lastItemCount})
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          prowlarr.syncing ||
                          !prowlarr.configured ||
                          prowlarrSyncMutation.isPending
                        }
                        onClick={() =>
                          prowlarrSyncMutation.mutate(idx.indexerId)
                        }
                      >
                        {t("dashboard.prowlarr.sync_now")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      {/* BitTorrent Clients */}
      {bittorrentClients.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-4 w-4 text-primary" />
              <span>{t("dashboard.bittorrent.title")}</span>
            </CardTitle>
            <CardDescription>
              {t("dashboard.bittorrent.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("torrents.bittorrent.client")}</TableHead>
                  <TableHead>{t("general.status")}</TableHead>
                  <TableHead className="text-right">
                    {t("dashboard.feeds.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bittorrentClients.map((client) => {
                  const result = clientTestResults[client.id];
                  const isEnabled = client.enabled && client.configured;
                  return (
                    <TableRow key={client.id}>
                      <TableCell>
                        <div className="font-medium">{client.name}</div>
                        {client.configured && client.url ? (
                          <div className="font-mono text-xs text-muted-foreground">
                            {client.url}
                          </div>
                        ) : null}
                        {result ? (
                          <div
                            className={`mt-0.5 text-xs ${
                              result.ok
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-destructive"
                            }`}
                          >
                            {result.ok
                              ? `${t("dashboard.bittorrent.connected")}${
                                  result.version ? ` (${result.version})` : ""
                                }`
                              : result.error}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant={isEnabled ? "success" : "secondary"}>
                          {isEnabled
                            ? t("dashboard.feeds.enabled")
                            : t("dashboard.feeds.disabled")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={
                            !client.configured || testClientMutation.isPending
                          }
                          onClick={() => testClientMutation.mutate(client.id)}
                        >
                          {t("dashboard.bittorrent.test_connection")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
