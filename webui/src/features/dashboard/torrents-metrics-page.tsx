import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { MagnetIcon } from "@/components/icons/magnet-icon";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import {
  autoRefreshMs,
  autoRefreshNames,
  durationSeconds,
  formatBucketLabel,
  normalizeBucket,
  resolutionNames,
  resolveAutoMultiplier,
  timeframeLengths,
  torrentTimeframeNames,
  type AutoRefreshInterval,
  type TorrentTimeframe,
} from "./metrics-utils";

const SERIES_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

type TorrentEventFilter = "all" | "created" | "updated";

export function TorrentsMetricsPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle([t("routes.torrents"), t("routes.dashboard")]);

  const [timeframe, setTimeframe] = useState<TorrentTimeframe>("hours_1");
  const [duration, setDuration] =
    useState<generated.MetricsBucketDuration>("minute");
  const [multiplierInput, setMultiplierInput] = useState<number | "AUTO">(1);
  const [source, setSource] = useState<string>("_all");
  const [eventFilter, setEventFilter] = useState<TorrentEventFilter>("all");
  const [autoRefresh, setAutoRefresh] =
    useState<AutoRefreshInterval>("seconds_30");
  const [showLegend, setShowLegend] = useState(true);

  const query = useQuery({
    queryKey: ["torrentMetrics", duration, source, timeframe],
    queryFn: ({ signal }) =>
      api.torrentMetrics(
        {
          input: {
            bucketDuration: duration,
            sources: source === "_all" ? undefined : [source],
            startTime: new Date(
              Date.now() - 1000 * timeframeLengths[timeframe],
            ).toISOString(),
          },
        },
        signal,
      ),
    refetchInterval: autoRefreshMs[autoRefresh],
  });

  useEffect(() => {
    if (query.error) {
      toast.error(
        `Failed to load torrent metrics: ${
          query.error instanceof Error
            ? query.error.message
            : String(query.error)
        }`,
      );
    }
  }, [query.error]);

  const availableSources = useMemo(() => {
    const fromApi = query.data?.torrent.listSources.sources;
    if (fromApi && fromApi.length > 0) {
      return fromApi;
    }
    return [{ key: "dht", name: "DHT" }];
  }, [query.data]);

  const { chartData, series, resolvedMultiplier } = useMemo(() => {
    const rawBuckets = query.data?.torrent.metrics.buckets ?? [];
    const now = new Date();
    const dates = rawBuckets.map((b) => new Date(b.bucket));
    const mult =
      multiplierInput === "AUTO"
        ? resolveAutoMultiplier(dates, duration, timeframe, now)
        : Math.max(1, multiplierInput);

    const startTime = new Date(
      now.getTime() - 1000 * timeframeLengths[timeframe],
    );
    const startBucketIdx = normalizeBucket(startTime, duration, mult).index;
    const nowBucketIdx = normalizeBucket(now, duration, mult).index;

    const relevantEvents: Array<"created" | "updated"> =
      eventFilter === "all" ? ["created", "updated"] : [eventFilter];

    const seriesSet = new Set<string>();
    const bucketMap = new Map<number, Record<string, number>>();

    for (const b of rawBuckets) {
      if (source !== "_all" && b.source !== source) continue;
      const ev = b.updated ? "updated" : "created";
      if (!relevantEvents.includes(ev)) continue;
      const norm = normalizeBucket(new Date(b.bucket), duration, mult);
      if (norm.index < startBucketIdx) continue;
      const seriesKey = `${b.source}/${ev}`;
      seriesSet.add(seriesKey);
      const entry = bucketMap.get(norm.index) ?? {};
      entry[seriesKey] = (entry[seriesKey] ?? 0) + b.count;
      bucketMap.set(norm.index, entry);
    }

    const sortedSeries = Array.from(seriesSet).sort();
    const nonEmptyIndices = Array.from(bucketMap.keys()).sort((a, b) => a - b);

    if (nonEmptyIndices.length === 0) {
      return { chartData: [], series: sortedSeries, resolvedMultiplier: mult };
    }

    const minIdx = Math.min(nonEmptyIndices[0], startBucketIdx);
    const maxIdx = Math.max(
      nonEmptyIndices[nonEmptyIndices.length - 1],
      nowBucketIdx,
    );
    const msMultiplier = 1000 * durationSeconds[duration] * mult;

    const rows: Array<Record<string, string | number>> = [];
    for (let idx = minIdx; idx <= maxIdx; idx += 1) {
      const date = new Date(idx * msMultiplier);
      const row: Record<string, string | number> = {
        label: formatBucketLabel(date, duration, i18n.language),
      };
      const entry = bucketMap.get(idx);
      for (const s of sortedSeries) {
        row[s] = entry?.[s] ?? 0;
      }
      rows.push(row);
    }

    return { chartData: rows, series: sortedSeries, resolvedMultiplier: mult };
  }, [
    query.data,
    multiplierInput,
    duration,
    timeframe,
    source,
    eventFilter,
    i18n.language,
  ]);

  const tfIndex = torrentTimeframeNames.indexOf(timeframe);
  const resIndex = resolutionNames.indexOf(duration);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <MagnetIcon className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold tracking-tight">
          {t("routes.torrents")}
        </h2>
      </div>

      {/* Controls Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* Timeframe */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("dashboard.metrics.timeframe")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <Select
              value={timeframe}
              onValueChange={(v) => setTimeframe(v as TorrentTimeframe)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {torrentTimeframeNames.map((tf) => (
                  <SelectItem key={tf} value={tf}>
                    {t(`dashboard.interval.${tf}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center justify-between gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex <= 0}
                onClick={() => setTimeframe(torrentTimeframeNames[0])}
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex <= 0}
                onClick={() =>
                  setTimeframe(torrentTimeframeNames[Math.max(0, tfIndex - 1)])
                }
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex >= torrentTimeframeNames.length - 1}
                onClick={() =>
                  setTimeframe(
                    torrentTimeframeNames[
                      Math.min(torrentTimeframeNames.length - 1, tfIndex + 1)
                    ],
                  )
                }
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex >= torrentTimeframeNames.length - 1}
                onClick={() =>
                  setTimeframe(
                    torrentTimeframeNames[torrentTimeframeNames.length - 1],
                  )
                }
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Resolution */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("dashboard.metrics.resolution")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={1}
                step={1}
                placeholder={String(resolvedMultiplier)}
                value={multiplierInput === "AUTO" ? "" : multiplierInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^\d+$/.test(val) && Number(val) >= 1) {
                    setMultiplierInput(Number(val));
                  } else {
                    setMultiplierInput("AUTO");
                  }
                }}
                className="h-8 w-16 px-2 text-xs"
              />
              <Select
                value={duration}
                onValueChange={(v) => {
                  setDuration(v as generated.MetricsBucketDuration);
                  setMultiplierInput("AUTO");
                }}
              >
                <SelectTrigger className="h-8 flex-1 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {resolutionNames.map((res) => (
                    <SelectItem key={res} value={res}>
                      {t(`dashboard.interval.${res}s`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={resolvedMultiplier <= 1}
                onClick={() =>
                  setMultiplierInput(Math.max(1, resolvedMultiplier - 1))
                }
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => setMultiplierInput(resolvedMultiplier + 1)}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={resIndex <= 0}
                onClick={() => {
                  setDuration(resolutionNames[Math.max(0, resIndex - 1)]);
                  setMultiplierInput("AUTO");
                }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={resIndex >= resolutionNames.length - 1}
                onClick={() => {
                  setDuration(
                    resolutionNames[
                      Math.min(resolutionNames.length - 1, resIndex + 1)
                    ],
                  );
                  setMultiplierInput("AUTO");
                }}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Source */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("torrents.source")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">{t("general.all")}</SelectItem>
                {availableSources.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant={source === "_all" ? "default" : "outline"}
                className="h-7 px-2 text-xs"
                onClick={() => setSource("_all")}
              >
                {t("general.all")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={source === "dht" ? "default" : "outline"}
                className="h-7 px-2 text-xs"
                onClick={() => setSource("dht")}
              >
                DHT
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Event */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("dashboard.metrics.event")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <Select
              value={eventFilter}
              onValueChange={(v) => setEventFilter(v as TorrentEventFilter)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("general.all")}</SelectItem>
                <SelectItem value="created">
                  {t("dashboard.event.created")}
                </SelectItem>
                <SelectItem value="updated">
                  {t("dashboard.event.updated")}
                </SelectItem>
              </SelectContent>
            </Select>
            <div className="flex flex-wrap gap-1">
              {(["all", "created", "updated"] as const).map((ev) => (
                <Button
                  key={ev}
                  type="button"
                  size="sm"
                  variant={eventFilter === ev ? "default" : "outline"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setEventFilter(ev)}
                >
                  {ev === "all" ? t("general.all") : t(`dashboard.event.${ev}`)}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Refresh */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("general.refresh")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <Select
              value={autoRefresh}
              onValueChange={(v) => setAutoRefresh(v as AutoRefreshInterval)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {autoRefreshNames.map((iv) => (
                  <SelectItem key={iv} value={iv}>
                    {t(`dashboard.interval.${iv}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 w-full text-xs"
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`}
              />
              <span>{t("general.refresh")}</span>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Throughput Chart */}
      <Card>
        <ProgressBar loading={query.isFetching} />
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle>{t("dashboard.metrics.throughput")}</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setShowLegend((s) => !s)}
            title={t("dashboard.metrics.toggle_legend")}
            aria-label={t("dashboard.metrics.toggle_legend")}
          >
            {showLegend ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4" />
            )}
          </Button>
        </CardHeader>
        <CardContent>
          {chartData.length === 0 ? (
            <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">
              {t("general.none")}
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      new Intl.NumberFormat(i18n.language).format(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      color: "var(--popover-foreground)",
                      borderRadius: "var(--radius)",
                      fontSize: "12px",
                    }}
                  />
                  {showLegend ? (
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                  ) : null}
                  {series.map((s, idx) => (
                    <Line
                      key={s}
                      type="monotone"
                      dataKey={s}
                      stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
