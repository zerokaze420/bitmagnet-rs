import { Fragment, useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Paginator } from "@/components/paginator/paginator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ProgressBar } from "@/components/ui/progress";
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
import { formatTimeAgo } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { cn, copyToClipboard } from "@/lib/utils";

const queueOrderByOptions: ReadonlyArray<{
  field: generated.QueueJobsOrderByField;
  defaultDesc: boolean;
  labelKey: string;
}> = [
  {
    field: "created_at",
    defaultDesc: true,
    labelKey: "dashboard.queues.created_at",
  },
  { field: "ran_at", defaultDesc: true, labelKey: "dashboard.queues.ran_at" },
  {
    field: "priority",
    defaultDesc: false,
    labelKey: "dashboard.queues.priority",
  },
];

function beautifyPayload(payload: string): string {
  try {
    return JSON.stringify(JSON.parse(payload), null, 2);
  } catch {
    return payload;
  }
}

export function QueuesJobsPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle([
    t("routes.jobs"),
    t("routes.queues"),
    t("routes.dashboard"),
  ]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [orderByField, setOrderByField] =
    useState<generated.QueueJobsOrderByField>("ran_at");
  const [descending, setDescending] = useState(true);
  const [queueFilter, setQueueFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<generated.QueueJobStatus[]>(
    [],
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [
      "queueJobs",
      page,
      limit,
      orderByField,
      descending,
      queueFilter,
      statusFilter,
    ],
    queryFn: ({ signal }) =>
      api.queueJobs(
        {
          input: {
            limit,
            page,
            totalCount: true,
            orderBy: [
              { field: orderByField, descending },
              ...(orderByField !== "created_at"
                ? [{ field: "created_at" as const, descending }]
                : []),
            ],
            facets: {
              queue: {
                aggregate: true,
                filter: queueFilter.length > 0 ? queueFilter : undefined,
              },
              status: {
                aggregate: true,
                filter: statusFilter.length > 0 ? statusFilter : undefined,
              },
            },
          },
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (query.error) {
      toast.error(
        `Error loading item results: ${
          query.error instanceof Error
            ? query.error.message
            : String(query.error)
        }`,
      );
    }
  }, [query.error]);

  const items = query.data?.items ?? [];
  const activeExpandedId =
    expandedId && items.some((i) => i.id === expandedId) ? expandedId : null;

  const toggleFacet = <T extends string>(
    current: T[],
    value: T,
    setter: (next: T[]) => void,
  ) => {
    setPage(1);
    if (current.length === 0) {
      setter([value]);
    } else if (current.includes(value)) {
      setter(current.filter((v) => v !== value));
    } else {
      setter([...current, value].sort());
    }
  };

  const handleCopy = async (text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      toast.success(t("torrents.copy_to_clipboard"));
    }
  };

  const queueAggs = query.data?.aggregations.queue ?? [];
  const statusAggs = query.data?.aggregations.status ?? [];

  const statusBadgeVariant = (status: generated.QueueJobStatus) => {
    switch (status) {
      case "processed":
        return "success" as const;
      case "failed":
        return "destructive" as const;
      case "retry":
        return "warning" as const;
      default:
        return "secondary" as const;
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      {/* Facet Sidebar */}
      <div className="space-y-3">
        <Card>
          <CardHeader className="p-3 pb-2">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("facets.queue")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-3 pt-0">
            {queueAggs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("general.none")}
              </p>
            ) : (
              queueAggs.map((agg) => {
                const filtered = queueFilter.length > 0;
                const checked = !filtered || queueFilter.includes(agg.value);
                return (
                  <label
                    key={agg.value}
                    className={cn(
                      "flex items-center justify-between gap-2 text-xs cursor-pointer",
                      !filtered && "opacity-75",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() =>
                          toggleFacet(queueFilter, agg.value, setQueueFilter)
                        }
                      />
                      <span>{agg.label}</span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {new Intl.NumberFormat(i18n.language).format(agg.count)}
                    </span>
                  </label>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3 pb-2">
            <CardTitle className="text-xs uppercase text-muted-foreground">
              {t("facets.status")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-3 pt-0">
            {statusAggs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("general.none")}
              </p>
            ) : (
              statusAggs.map((agg) => {
                const val = agg.value as generated.QueueJobStatus;
                const filtered = statusFilter.length > 0;
                const checked = !filtered || statusFilter.includes(val);
                return (
                  <label
                    key={agg.value}
                    className={cn(
                      "flex items-center justify-between gap-2 text-xs cursor-pointer",
                      !filtered && "opacity-75",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() =>
                          toggleFacet(statusFilter, val, setStatusFilter)
                        }
                      />
                      <span>
                        {t(`dashboard.queues.${agg.label}`, {
                          defaultValue: agg.label,
                        })}
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {new Intl.NumberFormat(i18n.language).format(agg.count)}
                    </span>
                  </label>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Jobs Table */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Select
            value={orderByField}
            onValueChange={(v) => {
              const field = v as generated.QueueJobsOrderByField;
              const opt = queueOrderByOptions.find((o) => o.field === field);
              setOrderByField(field);
              if (opt) setDescending(opt.defaultDesc);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {queueOrderByOptions.map((opt) => (
                <SelectItem key={opt.field} value={opt.field}>
                  {t(opt.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => {
              setDescending((d) => !d);
              setPage(1);
            }}
            title={t("torrents.order_direction_toggle")}
            aria-label={t("torrents.order_direction_toggle")}
          >
            {descending ? (
              <ArrowDown className="h-4 w-4" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void query.refetch()}
            title={t("general.refresh")}
            aria-label={t("general.refresh")}
          >
            <RefreshCw
              className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        </div>

        <div className="overflow-hidden rounded-lg border bg-card">
          <ProgressBar loading={query.isFetching} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t("dashboard.queues.queue")}</TableHead>
                <TableHead className="text-right">
                  {t("dashboard.queues.priority")}
                </TableHead>
                <TableHead>{t("general.status")}</TableHead>
                <TableHead>{t("general.error")}</TableHead>
                <TableHead>{t("dashboard.queues.created_at")}</TableHead>
                <TableHead>{t("dashboard.queues.ran_at")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-20 text-center text-sm text-muted-foreground"
                  >
                    {query.isFetching ? "" : t("general.none")}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((job) => {
                  const isExpanded = activeExpandedId === job.id;
                  return (
                    <Fragment key={job.id}>
                      <TableRow
                        className={cn(
                          "cursor-pointer",
                          isExpanded && "bg-muted/50",
                        )}
                        onClick={() =>
                          setExpandedId(isExpanded ? null : job.id)
                        }
                      >
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {job.id.slice(0, 8)}...
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {job.queue}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {new Intl.NumberFormat(i18n.language).format(
                            job.priority,
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(job.status)}>
                            {t(`dashboard.queues.${job.status}`, {
                              defaultValue: job.status,
                            })}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate text-xs text-destructive">
                          {job.error
                            ? job.error.length > 20
                              ? `${job.error.slice(0, 20)}...`
                              : job.error
                            : ""}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap text-xs text-muted-foreground"
                          title={job.createdAt}
                        >
                          {formatTimeAgo(job.createdAt, i18n.language)}
                        </TableCell>
                        <TableCell
                          className="whitespace-nowrap text-xs text-muted-foreground"
                          title={job.ranAt ?? undefined}
                        >
                          {job.ranAt
                            ? formatTimeAgo(job.ranAt, i18n.language)
                            : ""}
                        </TableCell>
                      </TableRow>

                      {isExpanded ? (
                        <TableRow className="bg-muted/20 hover:bg-muted/20">
                          <TableCell colSpan={7} className="space-y-3 p-4">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-semibold">ID:</span>
                              <button
                                type="button"
                                onClick={() => void handleCopy(job.id)}
                                className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono hover:bg-muted cursor-pointer"
                              >
                                <span>{job.id}</span>
                                <Copy className="h-3 w-3 text-muted-foreground" />
                              </button>
                            </div>

                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => void handleCopy(job.payload)}
                                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
                              >
                                <span>{t("dashboard.queues.payload")}</span>
                                <Copy className="h-3 w-3 text-muted-foreground" />
                              </button>
                              <pre className="max-h-72 overflow-auto rounded-md border bg-background p-3 font-mono text-xs">
                                {beautifyPayload(job.payload)}
                              </pre>
                            </div>

                            {job.error ? (
                              <div className="space-y-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(job.error ?? "")
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-destructive hover:underline cursor-pointer"
                                >
                                  <span>{t("general.error")}</span>
                                  <Copy className="h-3 w-3" />
                                </button>
                                <pre className="max-h-48 overflow-auto rounded-md border border-destructive/40 bg-destructive/5 p-3 font-mono text-xs text-destructive">
                                  {job.error}
                                </pre>
                              </div>
                            ) : null}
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

        <Paginator
          page={page}
          pageSize={limit}
          pageLength={items.length}
          totalLength={query.data?.totalCount}
          totalIsEstimate={false}
          showLastPage
          onPageChange={({ page: nextPage, pageSize }) => {
            setPage(nextPage);
            setLimit(pageSize);
          }}
        />
      </div>
    </div>
  );
}
