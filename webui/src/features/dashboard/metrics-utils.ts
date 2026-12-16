import { format } from "date-fns";
import { resolveDateLocale } from "@/lib/format";
import type * as generated from "@/lib/graphql/generated";

export const resolutionNames: readonly generated.MetricsBucketDuration[] = [
  "day",
  "hour",
  "minute",
] as const;

export const durationSeconds: Record<generated.MetricsBucketDuration, number> =
  {
    minute: 60,
    hour: 3600,
    day: 86400,
  };

export const torrentTimeframeNames = [
  "minutes_15",
  "minutes_30",
  "hours_1",
  "hours_6",
  "hours_12",
  "days_1",
  "weeks_1",
] as const;

export const queueTimeframeNames = [...torrentTimeframeNames, "all"] as const;

export type TorrentTimeframe = (typeof torrentTimeframeNames)[number];
export type QueueTimeframe = (typeof queueTimeframeNames)[number];

export const timeframeLengths: Record<QueueTimeframe, number> = {
  minutes_15: 900,
  minutes_30: 1800,
  hours_1: 3600,
  hours_6: 21600,
  hours_12: 43200,
  days_1: 86400,
  weeks_1: 604800,
  all: Infinity,
};

export const autoRefreshNames = [
  "off",
  "seconds_10",
  "seconds_30",
  "minutes_1",
  "minutes_5",
] as const;

export type AutoRefreshInterval = (typeof autoRefreshNames)[number];

export const autoRefreshMs: Record<AutoRefreshInterval, number | false> = {
  off: false,
  seconds_10: 10_000,
  seconds_30: 30_000,
  minutes_1: 60_000,
  minutes_5: 300_000,
};

export type NormalizedBucket = {
  index: number;
  start: Date;
};

export function normalizeBucket(
  date: Date,
  duration: generated.MetricsBucketDuration,
  multiplier: number,
): NormalizedBucket {
  const msMultiplier = 1000 * durationSeconds[duration] * multiplier;
  const index = Math.floor(date.getTime() / msMultiplier);
  return {
    index,
    start: new Date(index * msMultiplier),
  };
}

export function resolveAutoMultiplier(
  bucketDates: Date[],
  duration: generated.MetricsBucketDuration,
  timeframe: QueueTimeframe,
  now: Date = new Date(),
): number {
  const len = timeframeLengths[timeframe];
  const startDate = Number.isFinite(len)
    ? new Date(now.getTime() - len * 1000)
    : undefined;
  const startBucket = startDate
    ? normalizeBucket(startDate, duration, 1)
    : undefined;
  const nowBucket = normalizeBucket(now, duration, 1);

  const indices: number[] = [nowBucket.index];
  if (startBucket) {
    indices.push(startBucket.index);
  }
  for (const d of bucketDates) {
    const idx = normalizeBucket(d, duration, 1).index;
    if (!startBucket || idx >= startBucket.index) {
      indices.push(idx);
    }
  }

  const minIdx = Math.min(...indices);
  const maxIdx = Math.max(...indices);
  const span = maxIdx - minIdx;
  const targetSpan = 20;
  return Math.min(60, Math.max(Math.floor(span / (targetSpan * 5)) * 5, 1));
}

export function formatBucketLabel(
  date: Date,
  duration: generated.MetricsBucketDuration,
  locale: string,
): string {
  const dateLocale = resolveDateLocale(locale);
  const pattern =
    duration === "day" ? "d LLL" : duration === "hour" ? "d LLL H:00" : "H:mm";
  return format(date, pattern, { locale: dateLocale });
}
