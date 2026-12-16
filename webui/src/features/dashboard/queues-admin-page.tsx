import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { contentTypeList } from "@/features/torrents/content-types";
import { useAuth } from "@/lib/auth/auth-context";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import {
  AVAILABLE_QUEUE_NAMES,
  QUEUE_STATUS_NAMES,
} from "./queues-visualize-page";

type Stage = "PENDING" | "REQUESTING" | "DONE";

export function QueuesAdminPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  useDocumentTitle([
    t("routes.admin"),
    t("routes.queues"),
    t("routes.dashboard"),
  ]);

  const [purgeOpen, setPurgeOpen] = useState(false);
  const [enqueueOpen, setEnqueueOpen] = useState(false);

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

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("routes.admin")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="destructive"
            onClick={() => setPurgeOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            <span>{t("dashboard.queues.purge_jobs")}</span>
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => setEnqueueOpen(true)}
          >
            <RefreshCw className="h-4 w-4" />
            <span>
              {t("dashboard.queues.enqueue_torrent_processing_batch")}
            </span>
          </Button>
        </CardContent>
      </Card>

      <PurgeJobsDialog open={purgeOpen} onOpenChange={setPurgeOpen} />
      <EnqueueReprocessDialog
        open={enqueueOpen}
        onOpenChange={setEnqueueOpen}
      />
    </div>
  );
}

function PurgeJobsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>("PENDING");
  const [error, setError] = useState<string | null>(null);
  const [queues, setQueues] = useState<string[] | undefined>(undefined);
  const [statuses, setStatuses] = useState<
    generated.QueueJobStatus[] | undefined
  >(undefined);

  const mutation = useMutation({
    mutationFn: () =>
      api.queuePurgeJobs({
        input: { queues, statuses },
      }),
    onMutate: () => {
      setStage("REQUESTING");
      setError(null);
    },
    onSuccess: () => {
      setStage("DONE");
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : String(err));
      setStage("DONE");
    },
  });

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setStage("PENDING");
      setError(null);
      setQueues(undefined);
      setStatuses(undefined);
    }
    onOpenChange(next);
  };

  const toggleItem = <T extends string>(
    current: T[] | undefined,
    all: readonly T[],
    item: T,
    setter: (next: T[] | undefined) => void,
  ) => {
    const base = current ?? [];
    const next = base.includes(item)
      ? base.filter((v) => v !== item)
      : [...base, item];
    if (next.length === 0 || next.length === all.length) {
      setter(undefined);
    } else {
      setter(next);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dashboard.queues.purge_jobs")}</DialogTitle>
        </DialogHeader>

        {stage === "PENDING" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">
                {t("dashboard.queues.queues")}
              </p>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={queues === undefined}
                    onCheckedChange={() => setQueues(undefined)}
                  />
                  <span>{t("general.all")}</span>
                </label>
                {AVAILABLE_QUEUE_NAMES.map((q) => (
                  <label
                    key={q}
                    className="flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Checkbox
                      checked={Boolean(queues?.includes(q))}
                      onCheckedChange={() =>
                        toggleItem(queues, AVAILABLE_QUEUE_NAMES, q, setQueues)
                      }
                    />
                    <span className="font-mono text-xs">{q}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">{t("general.status")}</p>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={statuses === undefined}
                    onCheckedChange={() => setStatuses(undefined)}
                  />
                  <span>{t("general.all")}</span>
                </label>
                {QUEUE_STATUS_NAMES.map((s) => (
                  <label
                    key={s}
                    className="flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Checkbox
                      checked={Boolean(statuses?.includes(s))}
                      onCheckedChange={() =>
                        toggleItem(statuses, QUEUE_STATUS_NAMES, s, setStatuses)
                      }
                    />
                    <span>{t(`dashboard.queues.${s}`)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        ) : stage === "REQUESTING" ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="py-4 text-sm">
            {error ? (
              <p className="text-destructive">
                {t("general.error")}: {error}
              </p>
            ) : (
              <p className="text-emerald-600 dark:text-emerald-400">
                {t("dashboard.queues.queue_purged")}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("general.dismiss")}
          </Button>
          {stage === "PENDING" ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => mutation.mutate()}
            >
              {t("dashboard.queues.purge_jobs")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EnqueueReprocessDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [stage, setStage] = useState<Stage>("PENDING");
  const [purge, setPurge] = useState(true);
  const [localSearchDisabled, setLocalSearchDisabled] = useState(true);
  const [apisDisabled, setApisDisabled] = useState(true);
  const [classifierRematch, setClassifierRematch] = useState(false);
  const [orphans, setOrphans] = useState(false);
  const [selectedContentTypes, setSelectedContentTypes] = useState<string[]>([
    "all",
  ]);

  const mutation = useMutation({
    mutationFn: () =>
      api.queueEnqueueReprocessTorrentsBatch({
        input: {
          purge,
          apisDisabled,
          localSearchDisabled,
          classifierRematch,
          contentTypes: selectedContentTypes.includes("all")
            ? undefined
            : selectedContentTypes.map((ct) =>
                ct === "null" ? null : (ct as generated.ContentType),
              ),
          orphans: orphans ? true : undefined,
        },
      }),
    onMutate: () => setStage("REQUESTING"),
    onSuccess: () => setStage("DONE"),
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
      onOpenChange(false);
    },
  });

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setStage("PENDING");
      setPurge(true);
      setLocalSearchDisabled(true);
      setApisDisabled(true);
      setClassifierRematch(false);
      setOrphans(false);
      setSelectedContentTypes(["all"]);
    }
    onOpenChange(next);
  };

  const toggleContentType = (key: string) => {
    if (key === "all") {
      setSelectedContentTypes(["all"]);
      return;
    }
    setOrphans(false);
    const withoutAll = selectedContentTypes.filter((k) => k !== "all");
    const next = withoutAll.includes(key)
      ? withoutAll.filter((k) => k !== key)
      : [...withoutAll, key];
    setSelectedContentTypes(next.length === 0 ? ["all"] : next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t("dashboard.queues.enqueue_torrent_processing_batch")}
          </DialogTitle>
        </DialogHeader>

        {stage === "PENDING" ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-purge"
                checked={purge}
                onCheckedChange={(c) => setPurge(Boolean(c))}
              />
              <Label htmlFor="batch-purge" className="cursor-pointer">
                {t("dashboard.queues.purge_queue_jobs")}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-local-search"
                checked={!localSearchDisabled}
                onCheckedChange={(c) => {
                  const enabled = Boolean(c);
                  setLocalSearchDisabled(!enabled);
                  if (!enabled) setApisDisabled(true);
                }}
              />
              <Label htmlFor="batch-local-search" className="cursor-pointer">
                {t("torrents.reprocess.match_content_by_local_search")}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-api-search"
                checked={!apisDisabled}
                onCheckedChange={(c) => setApisDisabled(!c)}
              />
              <Label htmlFor="batch-api-search" className="cursor-pointer">
                {t("torrents.reprocess.match_content_by_external_api_search")}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-rematch"
                checked={classifierRematch}
                onCheckedChange={(c) => setClassifierRematch(Boolean(c))}
              />
              <Label htmlFor="batch-rematch" className="cursor-pointer">
                {t("torrents.reprocess.force_rematch")}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="batch-orphans"
                checked={orphans}
                onCheckedChange={(c) => {
                  const checked = Boolean(c);
                  setOrphans(checked);
                  if (checked) setSelectedContentTypes(["all"]);
                }}
              />
              <Label htmlFor="batch-orphans" className="cursor-pointer">
                {t("dashboard.queues.process_orphaned_torrents_only")}
              </Label>
            </div>

            <div className="space-y-2 pt-2">
              <Label>{t("facets.content_type")}</Label>
              <div className="grid grid-cols-2 gap-1.5 rounded-md border p-3">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={selectedContentTypes.includes("all")}
                    onCheckedChange={() => toggleContentType("all")}
                  />
                  <span>{t("content_types.plural.all")}</span>
                </label>
                {contentTypeList.map((ct) => (
                  <label
                    key={ct.key}
                    className="flex items-center gap-2 text-xs cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedContentTypes.includes(ct.key)}
                      onCheckedChange={() => toggleContentType(ct.key)}
                    />
                    <span>{t(ct.pluralKey)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        ) : stage === "REQUESTING" ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="py-4 text-sm text-emerald-600 dark:text-emerald-400">
            {t("dashboard.queues.jobs_enqueued")}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("general.dismiss")}
          </Button>
          {stage === "PENDING" ? (
            <Button type="button" onClick={() => mutation.mutate()}>
              {t("dashboard.queues.enqueue_jobs")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
