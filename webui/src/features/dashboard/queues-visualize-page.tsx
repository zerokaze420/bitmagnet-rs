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
  Bar,
  BarChart,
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
import {
  durationToSeconds,
  formatSecondsDuration,
  parseDuration,
} from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import {
  autoRefreshMs,
  autoRefreshNames,
  durationSeconds,
  formatBucketLabel,
  normalizeBucket,
  queueTimeframeNames,
  resolutionNames,
  resolveAutoMultiplier,
  timeframeLengths,
  type AutoRefreshInterval,
  type QueueTimeframe,
} from "./metrics-utils";

export const AVAILABLE_QUEUE_NAMES = [
  "process_torrent",
  "process_torrent_batch",
] as const;

export const QUEUE_STATUS_NAMES: readonly generated.QueueJobStatus[] = [
  "pending",
  "processed",
  "retry",
  "failed",
] as const;

type QueueEventFilter = "all" | "created" | "processed" | "failed";

const STATUS_COLORS: Record<generated.QueueJobStatus, string> = {
  pending: "var(--chart-1)",
  processed: "var(--chart-2)",
  retry: "var(--chart-3)",
  failed: "var(--chart-4)",
};

const EVENT_COLORS: Record<"created" | "processed" | "failed", string> = {
  created: "var(--chart-1)",
  processed: "var(--chart-2)",
  failed: "var(--chart-4)",
};

export function QueuesVisualizePage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle([
    t("routes.visualize"),
    t("routes.queues"),
    t("routes.dashboard"),
  ]);

  const [timeframe, setTimeframe] = useState<QueueTimeframe>("all");
  const [duration, setDuration] = useState<
    generated.MetricsBucketDuration | "AUTO"
  >("AUTO");
  const [multiplierInput, setMultiplierInput] = useState<number | "AUTO">(
    "AUTO",
  );
  const [queueFilter, setQueueFilter] = useState<string>("_all");
  const [eventFilter, setEventFilter] = useState<QueueEventFilter>("all");
  const [autoRefresh, setAutoRefresh] =
    useState<AutoRefreshInterval>("seconds_30");
  const [showTotalsLegend, setShowTotalsLegend] = useState(true);
  const [showTimelineLegend, setShowTimelineLegend] = useState(true);

  const query = useQuery({
    queryKey: ["queueMetrics", duration, queueFilter, timeframe],
    queryFn: async ({ signal }) => {
      const startTime =
        timeframe === "all"
          ? undefined
          : new Date(
              Date.now() - 1000 * timeframeLengths[timeframe],
            ).toISOString();
      const queues = queueFilter === "_all" ? undefined : [queueFilter];
      const initialDuration: generated.MetricsBucketDuration =
        duration === "AUTO" ? "hour" : duration;

      const res = await api.queueMetrics(
        {
          input: {
            bucketDuration: initialDuration,
            queues,
            startTime,
          },
        },
        signal,
      );

      if (
        timeframe === "all" &&
        duration === "AUTO" &&
        res.buckets.length > 0
      ) {
        const times = res.buckets.flatMap((b) =>
          b.ranAtBucket
            ? [
                new Date(b.createdAtBucket).getTime(),
                new Date(b.ranAtBucket).getTime(),
              ]
            : [new Date(b.createdAtBucket).getTime()],
        );
        const spanHours =
          (Math.max(...times, Date.now()) - Math.min(...times)) / 3_600_000;
        if (spanHours < 12) {
          const fine = await api.queueMetrics(
            {
              input: {
                bucketDuration: "minute",
                queues,
                startTime,
              },
            },
            signal,
          );
          return {
            buckets: fine.buckets,
            resolvedDuration: "minute" as generated.MetricsBucketDuration,
          };
        }
      }

      return { buckets: res.buckets, resolvedDuration: initialDuration };
    },
    refetchInterval: autoRefreshMs[autoRefresh],
  });

  const activeDuration: generated.MetricsBucketDuration =
    duration === "AUTO" ? (query.data?.resolvedDuration ?? "hour") : duration;

  useEffect(() => {
    if (query.error) {
      toast.error(
        `Failed to load queue metrics: ${
          query.error instanceof Error
            ? query.error.message
            : String(query.error)
        }`,
      );
    }
  }, [query.error]);

  const computed = useMemo(() => {
    const rawBuckets = query.data?.buckets ?? [];
    const now = new Date();
    const dates: Date[] = [];
    for (const b of rawBuckets) {
      dates.push(new Date(b.createdAtBucket));
      if (b.ranAtBucket) dates.push(new Date(b.ranAtBucket));
    }

    const mult =
      multiplierInput === "AUTO"
        ? resolveAutoMultiplier(dates, activeDuration, timeframe, now)
        : Math.max(1, multiplierInput);

    const len = timeframeLengths[timeframe];
    const earliestBucketIdx = Number.isFinite(len)
      ? normalizeBucket(
          new Date(now.getTime() - len * 1000),
          activeDuration,
          mult,
        ).index
      : -Infinity;
    const nowBucketIdx = normalizeBucket(now, activeDuration, mult).index;

    const relevantEvents: Array<"created" | "processed" | "failed"> =
      eventFilter === "all"
        ? ["created", "processed", "failed"]
        : [eventFilter];

    const relevantStatuses: generated.QueueJobStatus[] =
      eventFilter === "created"
        ? ["pending"]
        : eventFilter === "processed"
          ? ["processed"]
          : eventFilter === "failed"
            ? ["retry", "failed"]
            : ["pending", "processed", "retry", "failed"];

    const totalsByQueue = new Map<
      string,
      Record<generated.QueueJobStatus, number>
    >();
    const timelineBuckets = new Map<
      number,
      Record<string, { count: number; latencySum: number }>
    >();
    const activeQueues = new Set<string>();

    for (const b of rawBuckets) {
      if (queueFilter !== "_all" && b.queue !== queueFilter) continue;

      const createdIdx = normalizeBucket(
        new Date(b.createdAtBucket),
        activeDuration,
        mult,
      ).index;
      const ranIdx = b.ranAtBucket
        ? normalizeBucket(new Date(b.ranAtBucket), activeDuration, mult).index
        : null;

      let latencySec = 0;
      if (b.latency) {
        try {
          latencySec = durationToSeconds(parseDuration(b.latency));
        } catch {
          latencySec = 0;
        }
      }

      const statusIdx = b.status === "pending" ? createdIdx : ranIdx;
      if (statusIdx !== null && statusIdx >= earliestBucketIdx) {
        activeQueues.add(b.queue);
        const qTotals = totalsByQueue.get(b.queue) ?? {
          pending: 0,
          processed: 0,
          retry: 0,
          failed: 0,
        };
        qTotals[b.status] = (qTotals[b.status] ?? 0) + b.count;
        totalsByQueue.set(b.queue, qTotals);
      }

      if (
        relevantEvents.includes("created") &&
        createdIdx >= earliestBucketIdx
      ) {
        activeQueues.add(b.queue);
        const key = `${b.queue}::created`;
        const entry = timelineBuckets.get(createdIdx) ?? {};
        const prev = entry[key] ?? { count: 0, latencySum: 0 };
        entry[key] = { count: prev.count + b.count, latencySum: 0 };
        timelineBuckets.set(createdIdx, entry);
      }

      if (
        ranIdx !== null &&
        ranIdx >= earliestBucketIdx &&
        ranIdx <= nowBucketIdx &&
        (b.status === "processed" || b.status === "failed") &&
        relevantEvents.includes(b.status)
      ) {
        activeQueues.add(b.queue);
        const key = `${b.queue}::${b.status}`;
        const entry = timelineBuckets.get(ranIdx) ?? {};
        const prev = entry[key] ?? { count: 0, latencySum: 0 };
        entry[key] = {
          count: prev.count + b.count,
          latencySum: prev.latencySum + latencySec * b.count,
        };
        timelineBuckets.set(ranIdx, entry);
      }
    }

    const queues = Array.from(activeQueues).sort();
    const totalsData = queues.map((q) => {
      const row = totalsByQueue.get(q) ?? {
        pending: 0,
        processed: 0,
        retry: 0,
        failed: 0,
      };
      return { queue: q, ...row };
    });

    const nonEmptyIndices = Array.from(timelineBuckets.keys()).sort(
      (a, b) => a - b,
    );
    const showLatency =
      relevantEvents.includes("processed") || relevantEvents.includes("failed");

    let span = 0;
    const timelineData: Array<Record<string, string | number | null>> = [];
    if (nonEmptyIndices.length > 0) {
      const minIdx = Number.isFinite(earliestBucketIdx)
        ? Math.min(nonEmptyIndices[0], earliestBucketIdx)
        : nonEmptyIndices[0];
      const maxIdx = Math.max(
        nonEmptyIndices[nonEmptyIndices.length - 1],
        nowBucketIdx,
      );
      span = maxIdx - minIdx;
      const msMultiplier = 1000 * durationSeconds[activeDuration] * mult;

      for (let idx = minIdx; idx <= maxIdx; idx += 1) {
        const date = new Date(idx * msMultiplier);
        const row: Record<string, string | number | null> = {
          label: formatBucketLabel(date, activeDuration, i18n.language),
        };
        const entry = timelineBuckets.get(idx);

        for (const q of queues) {
          let latCount = 0;
          let latTotal = 0;
          for (const ev of relevantEvents) {
            const val = entry?.[`${q}::${ev}`];
            row[`${q}: ${t(`dashboard.queues.${ev}`)}`] = val?.count ?? 0;
            if (ev !== "created" && val) {
              latCount += val.count;
              latTotal += val.latencySum;
            }
          }
          if (showLatency) {
            row[`${q}: ${t("dashboard.queues.latency")}`] =
              latCount > 0 ? latTotal / latCount : null;
          }
        }
        timelineData.push(row);
      }
    }

    return {
      queues,
      totalsData,
      timelineData,
      relevantEvents,
      relevantStatuses,
      showLatency,
      resolvedMultiplier: mult,
      bucketSpan: span,
      hasData: nonEmptyIndices.length > 0,
    };
  }, [
    query.data,
    multiplierInput,
    activeDuration,
    timeframe,
    eventFilter,
    queueFilter,
    i18n.language,
    t,
  ]);

  const tfIndex = queueTimeframeNames.indexOf(timeframe);
  const resIndex = resolutionNames.indexOf(activeDuration);

  return (
    <div className="space-y-4">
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
              onValueChange={(v) => setTimeframe(v as QueueTimeframe)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {queueTimeframeNames.map((tf) => (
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
                onClick={() => setTimeframe(queueTimeframeNames[0])}
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex <= 0}
                onClick={() =>
                  setTimeframe(queueTimeframeNames[Math.max(0, tfIndex - 1)])
                }
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                disabled={tfIndex >= queueTimeframeNames.length - 1}
                onClick={() =>
                  setTimeframe(
                    queueTimeframeNames[
                      Math.min(queueTimeframeNames.length - 1, tfIndex + 1)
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
                disabled={tfIndex >= queueTimeframeNames.length - 1}
                onClick={() =>
                  setTimeframe(
                    queueTimeframeNames[queueTimeframeNames.length - 1],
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
                placeholder={String(computed.resolvedMultiplier)}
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
                value={activeDuration}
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
                disabled={computed.resolvedMultiplier <= 1}
                onClick={() =>
                  setMultiplierInput(
                    Math.max(1, computed.resolvedMultiplier - 1),
                  )
                }
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() =>
                  setMultiplierInput(computed.resolvedMultiplier + 1)
                }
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

        {/* Queue */}
        <Card>
          <CardHeader className="p-3 pb-1.5">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("dashboard.queues.queue")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-0">
            <Select value={queueFilter} onValueChange={setQueueFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">{t("general.all")}</SelectItem>
                {AVAILABLE_QUEUE_NAMES.map((q) => (
                  <SelectItem key={q} value={q}>
                    {q}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant={queueFilter === "_all" ? "default" : "outline"}
                className="h-7 px-2 text-xs"
                onClick={() => setQueueFilter("_all")}
              >
                {t("general.all")}
              </Button>
              {AVAILABLE_QUEUE_NAMES.map((q) => (
                <Button
                  key={q}
                  type="button"
                  size="sm"
                  variant={queueFilter === q ? "default" : "outline"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setQueueFilter(q)}
                >
                  {q === "process_torrent" ? "single" : "batch"}
                </Button>
              ))}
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
              onValueChange={(v) => setEventFilter(v as QueueEventFilter)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("general.all")}</SelectItem>
                <SelectItem value="created">
                  {t("dashboard.queues.created")}
                </SelectItem>
                <SelectItem value="processed">
                  {t("dashboard.queues.processed")}
                </SelectItem>
                <SelectItem value="failed">
                  {t("dashboard.queues.failed")}
                </SelectItem>
              </SelectContent>
            </Select>
            <div className="flex flex-wrap gap-1">
              {(["all", "created", "processed", "failed"] as const).map(
                (ev) => (
                  <Button
                    key={ev}
                    type="button"
                    size="sm"
                    variant={eventFilter === ev ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    onClick={() => setEventFilter(ev)}
                  >
                    {ev === "all"
                      ? t("general.all")
                      : t(`dashboard.queues.${ev}`)}
                  </Button>
                ),
              )}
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

      <ProgressBar loading={query.isFetching} />

      {/* Charts Grid */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Totals by Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>
              {t("dashboard.queues.total_counts_by_status")}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowTotalsLegend((s) => !s)}
              title={t("dashboard.metrics.toggle_legend")}
              aria-label={t("dashboard.metrics.toggle_legend")}
            >
              {showTotalsLegend ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </Button>
          </CardHeader>
          <CardContent>
            {computed.totalsData.length === 0 ? (
              <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">
                {t("general.none")}
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={computed.totalsData} layout="vertical">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickFormatter={(v: number) =>
                        new Intl.NumberFormat(i18n.language).format(v)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="queue"
                      width={150}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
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
                    {showTotalsLegend ? (
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                    ) : null}
                    {computed.relevantStatuses.map((status) => (
                      <Bar
                        key={status}
                        dataKey={status}
                        name={t(`dashboard.queues.${status}`)}
                        fill={STATUS_COLORS[status]}
                        isAnimationActive={false}
                        radius={[0, 3, 3, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Throughput & Latency */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>
              {t("dashboard.metrics.throughput")} &amp;{" "}
              {t("dashboard.queues.latency")}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowTimelineLegend((s) => !s)}
              title={t("dashboard.metrics.toggle_legend")}
              aria-label={t("dashboard.metrics.toggle_legend")}
            >
              {showTimelineLegend ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </Button>
          </CardHeader>
          <CardContent>
            {computed.timelineData.length === 0 ? (
              <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">
                {t("general.none")}
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={computed.timelineData}>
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
                      yAxisId="yCount"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: number) =>
                        new Intl.NumberFormat(i18n.language).format(v)
                      }
                    />
                    {computed.showLatency ? (
                      <YAxis
                        yAxisId="yLatency"
                        orientation="right"
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) =>
                          formatSecondsDuration(v, i18n.language)
                        }
                      />
                    ) : null}
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        color: "var(--popover-foreground)",
                        borderRadius: "var(--radius)",
                        fontSize: "12px",
                      }}
                      formatter={(value, name) => {
                        const num =
                          typeof value === "number" ? value : Number(value);
                        if (
                          String(name).includes(t("dashboard.queues.latency"))
                        ) {
                          return [
                            formatSecondsDuration(num, i18n.language),
                            name,
                          ];
                        }
                        return [
                          new Intl.NumberFormat(i18n.language).format(num),
                          name,
                        ];
                      }}
                    />
                    {showTimelineLegend ? (
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                    ) : null}
                    {computed.queues.flatMap((q) => {
                      const lines = computed.relevantEvents.map((ev) => {
                        const dataKey = `${q}: ${t(`dashboard.queues.${ev}`)}`;
                        return (
                          <Line
                            key={dataKey}
                            yAxisId="yCount"
                            type="monotone"
                            dataKey={dataKey}
                            stroke={EVENT_COLORS[ev]}
                            strokeWidth={2}
                            dot={false}
                            isAnimationActive={false}
                          />
                        );
                      });
                      if (computed.showLatency) {
                        const latKey = `${q}: ${t("dashboard.queues.latency")}`;
                        lines.push(
                          <Line
                            key={latKey}
                            yAxisId="yLatency"
                            type="monotone"
                            dataKey={latKey}
                            stroke="var(--chart-5)"
                            strokeDasharray="4 4"
                            strokeWidth={2}
                            dot={false}
                            connectNulls
                            isAnimationActive={false}
                          />,
                        );
                      }
                      return lines;
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
