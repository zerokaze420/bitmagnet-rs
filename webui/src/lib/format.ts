import {
  formatDistanceToNow,
  formatDuration as formatDateFnsDuration,
  type Duration as DateFnsDuration,
  type Locale,
} from "date-fns";
import {
  ar,
  ca,
  de,
  enUS,
  es,
  fr,
  hi,
  ja,
  nl,
  pl,
  pt,
  ru,
  tr,
  uk,
  zhCN,
} from "date-fns/locale";
import { filesize } from "filesize";

export type DateType = Date | string | number;

const locales: Record<string, Locale> = {
  ar,
  ca,
  de,
  en: enUS,
  es,
  fr,
  hi,
  ja,
  nl,
  pl,
  pt,
  ru,
  tr,
  uk,
  zh: zhCN,
};

export function resolveDateLocale(locale: string): Locale {
  return locales[locale] ?? enUS;
}

export function formatTimeAgo(date: DateType, locale: string): string {
  try {
    return formatDistanceToNow(new Date(date), {
      addSuffix: true,
      locale: resolveDateLocale(locale),
    });
  } catch {
    return String(date);
  }
}

export function formatDuration(
  duration: DateFnsDuration,
  locale: string,
): string {
  return formatDateFnsDuration(duration, {
    locale: resolveDateLocale(locale),
  });
}

export function formatSecondsDuration(
  totalSeconds: number | null | undefined,
  locale: string,
): string {
  if (!totalSeconds) {
    return "0";
  }
  let remaining = Math.round(totalSeconds);
  if (remaining <= 0) {
    return "0";
  }
  const days = Math.floor(remaining / 86_400);
  remaining %= 86_400;
  const hours = Math.floor(remaining / 3_600);
  remaining %= 3_600;
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  const duration: DateFnsDuration = {};
  if (days > 0) duration.days = days;
  if (hours > 0) duration.hours = hours;
  if (minutes > 0 && hours < 5 && days === 0) duration.minutes = minutes;
  if (seconds > 0 && minutes < 5 && hours === 0 && days === 0) {
    duration.seconds = seconds;
  }
  if (Object.keys(duration).length === 0) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  return formatDuration(duration, locale) || "0";
}

export function formatFilesize(
  value: number,
  locale: string,
  base: 2 | 10 = 2,
): string {
  return filesize(value, { locale, base });
}

export function formatIntEstimate(
  n: number,
  locale: string,
  isEstimate = true,
  sigFigs = 2,
): string {
  let rounded = n;
  if (isEstimate && rounded > 0 && sigFigs > 0) {
    const magnitude = Math.floor(Math.log10(Math.abs(rounded)));
    const scale = Math.pow(10, magnitude - (sigFigs - 1));
    rounded = Math.round(rounded / scale) * scale;
  }
  const formatted = new Intl.NumberFormat(locale).format(rounded);
  return isEstimate ? `~${formatted}` : formatted;
}

export type ParsedDuration = {
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
};

const numbers = "\\d+(?:[.,]\\d+)?";
const datePattern = `(?:(${numbers})Y)?(?:(${numbers})M)?(?:(${numbers})W)?(?:(${numbers})D)?`;
const timePattern = `(?:(${numbers})H)?(?:(${numbers})M)?(?:(${numbers})S)?`;
export const durationPattern = new RegExp(
  `^P${datePattern}(?:T${timePattern})?$`,
);

export function parseDuration(str: string): ParsedDuration {
  const match = str.replaceAll(",", ".").match(durationPattern);
  if (!match) {
    throw new RangeError(`invalid duration: ${str}`);
  }
  const [, years, months, weeks, days, hours, minutes, seconds] = match;
  const parts = [years, months, weeks, days, hours, minutes, seconds];
  if (parts.every((p) => p === undefined)) {
    throw new RangeError(`invalid duration: ${str}`);
  }
  const fractionalCount = parts.filter((p) => p?.includes(".")).length;
  if (fractionalCount > 1) {
    throw new RangeError("only the smallest unit can be fractional");
  }
  return {
    years: years !== undefined ? Number(years) : undefined,
    months: months !== undefined ? Number(months) : undefined,
    weeks: weeks !== undefined ? Number(weeks) : undefined,
    days: days !== undefined ? Number(days) : undefined,
    hours: hours !== undefined ? Number(hours) : undefined,
    minutes: minutes !== undefined ? Number(minutes) : undefined,
    seconds: seconds !== undefined ? Number(seconds) : undefined,
  };
}

export function durationToSeconds(
  durationInput: ParsedDuration | string,
  startDate: Date = new Date(),
): number {
  const d =
    typeof durationInput === "string"
      ? parseDuration(durationInput)
      : durationInput;
  const end = new Date(startDate.getTime());
  if (d.years) end.setFullYear(end.getFullYear() + d.years);
  if (d.months) end.setMonth(end.getMonth() + d.months);
  if (d.weeks) end.setDate(end.getDate() + d.weeks * 7);
  if (d.days) end.setDate(end.getDate() + d.days);
  let ms = end.getTime();
  if (d.hours) ms += d.hours * 3_600_000;
  if (d.minutes) ms += d.minutes * 60_000;
  if (d.seconds) ms += d.seconds * 1_000;
  const endAdjusted = new Date(ms);
  const tzOffsetDelta =
    (startDate.getTimezoneOffset() - endAdjusted.getTimezoneOffset()) * 60;
  return (endAdjusted.getTime() - startDate.getTime()) / 1000 + tzOffsetDelta;
}
