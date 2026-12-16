import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  PlayCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth/auth-context";
import { api } from "@/lib/graphql/api";
import { cn } from "@/lib/utils";

export type HealthDisplayStatus =
  "up" | "down" | "degraded" | "error" | "unknown" | "started" | "inactive";

export type HealthViewModel = {
  status: HealthDisplayStatus;
  checks: Array<{
    key: string;
    status: HealthDisplayStatus;
    error?: string | null;
  }>;
  workers: Array<{
    key: string;
    started: boolean;
  }>;
  errorMessage?: string;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useHealthStatus(): HealthViewModel {
  const { canRead } = useAuth();
  const { data, error } = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => api.healthCheck(signal),
    enabled: canRead,
    refetchInterval: 10_000,
    retry: false,
  });

  if (!canRead) {
    return { status: "unknown", checks: [], workers: [] };
  }
  if (error) {
    return {
      status: "error",
      checks: [],
      workers: [],
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
  if (!data) {
    return { status: "unknown", checks: [], workers: [] };
  }

  const rawStatus = data.health.status;
  const status: HealthDisplayStatus =
    rawStatus === "down" ? "degraded" : (rawStatus as HealthDisplayStatus);

  return {
    status,
    checks: data.health.checks.map((c) => ({
      key: c.key,
      status: c.status as HealthDisplayStatus,
      error: c.error,
    })),
    workers: data.workers.listAll.workers.map((w) => ({
      key: w.key,
      started: w.started,
    })),
  };
}

export function HealthStatusIcon({
  status,
  className,
}: {
  status: HealthDisplayStatus;
  className?: string;
}) {
  switch (status) {
    case "up":
      return (
        <CheckCircle2
          className={cn("h-4 w-4 text-emerald-500", className)}
          aria-hidden="true"
        />
      );
    case "started":
      return (
        <PlayCircle
          className={cn("h-4 w-4 text-emerald-500", className)}
          aria-hidden="true"
        />
      );
    case "degraded":
    case "down":
      return (
        <AlertTriangle
          className={cn("h-4 w-4 text-amber-500", className)}
          aria-hidden="true"
        />
      );
    case "error":
      return (
        <AlertCircle
          className={cn("h-4 w-4 text-destructive", className)}
          aria-hidden="true"
        />
      );
    case "inactive":
      return (
        <Circle
          className={cn("h-4 w-4 text-muted-foreground", className)}
          aria-hidden="true"
        />
      );
    default:
      return (
        <Clock
          className={cn("h-4 w-4 text-muted-foreground", className)}
          aria-hidden="true"
        />
      );
  }
}

export function HealthSummary({ health }: { health: HealthViewModel }) {
  const { t } = useTranslation();

  if (health.errorMessage) {
    return (
      <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
        {t("health.check_failed_with_error")}: {health.errorMessage}
      </p>
    );
  }

  const hasAnyError =
    health.status === "down" ||
    health.status === "degraded" ||
    health.checks.some((c) => Boolean(c.error));

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10" />
          <TableHead>{t("health.component")}</TableHead>
          <TableHead>{t("general.status")}</TableHead>
          {hasAnyError ? <TableHead>{t("general.error")}</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {health.checks.map((check) => (
          <TableRow key={check.key}>
            <TableCell>
              <HealthStatusIcon status={check.status} />
            </TableCell>
            <TableCell className="font-medium">
              {t(`health.components.${check.key}`, { defaultValue: check.key })}
            </TableCell>
            <TableCell>
              {t(`health.statuses.${check.status}`, {
                defaultValue: check.status,
              })}
            </TableCell>
            {hasAnyError ? (
              <TableCell className="text-xs text-destructive">
                {check.error ?? ""}
              </TableCell>
            ) : null}
          </TableRow>
        ))}
        {health.workers.map((worker) => {
          const wStatus: HealthDisplayStatus = worker.started
            ? "started"
            : "inactive";
          return (
            <TableRow key={worker.key}>
              <TableCell>
                <HealthStatusIcon status={wStatus} />
              </TableCell>
              <TableCell className="font-medium">
                {t("health.worker")}:{" "}
                {t(`health.workers.${worker.key}`, {
                  defaultValue: worker.key,
                })}
              </TableCell>
              <TableCell>{t(`health.statuses.${wStatus}`)}</TableCell>
              {hasAnyError ? <TableCell /> : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
