import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";

export function TorrentReprocess({
  infoHashes = [],
  searchInput,
  onUpdated,
}: {
  infoHashes?: string[];
  searchInput?: generated.TorrentContentSearchQueryInput;
  onUpdated?: () => void;
}) {
  const { t } = useTranslation();
  const [localSearchDisabled, setLocalSearchDisabled] = useState(true);
  const [apisDisabled, setApisDisabled] = useState(true);
  const [classifierRematch, setClassifierRematch] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      if (searchInput) {
        await api.torrentReprocessBySearch({
          input: {
            search: searchInput,
            classifierRematch,
            apisDisabled,
            localSearchDisabled,
          },
        });
      } else {
        await api.torrentReprocess({
          input: {
            infoHashes,
            classifierRematch,
            apisDisabled,
            localSearchDisabled,
          },
        });
      }
    },
    onSuccess: () => {
      onUpdated?.();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const canReprocess =
    !mutation.isPending && (Boolean(searchInput) || infoHashes.length > 0);

  return (
    <div className="space-y-3 py-2">
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Checkbox
            id="reprocess-local-search"
            checked={!localSearchDisabled}
            onCheckedChange={(checked) => {
              const enabled = Boolean(checked);
              setLocalSearchDisabled(!enabled);
              if (!enabled) {
                setApisDisabled(true);
              }
            }}
          />
          <Label htmlFor="reprocess-local-search" className="cursor-pointer">
            {t("torrents.reprocess.match_content_by_local_search")}
          </Label>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="reprocess-api-search"
            checked={!apisDisabled}
            onCheckedChange={(checked) => {
              const enabled = Boolean(checked);
              setApisDisabled(!enabled);
              if (enabled) {
                setLocalSearchDisabled(false);
              }
            }}
          />
          <Label htmlFor="reprocess-api-search" className="cursor-pointer">
            {t("torrents.reprocess.match_content_by_external_api_search")}
          </Label>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="reprocess-rematch"
            checked={classifierRematch}
            onCheckedChange={(checked) =>
              setClassifierRematch(Boolean(checked))
            }
          />
          <Label htmlFor="reprocess-rematch" className="cursor-pointer">
            {t("torrents.reprocess.force_rematch")}
          </Label>
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        disabled={!canReprocess}
        onClick={() => mutation.mutate()}
      >
        <RefreshCw
          className={`h-4 w-4 ${mutation.isPending ? "animate-spin" : ""}`}
        />
        <span>{t("torrents.reprocess.reprocess")}</span>
      </Button>
    </div>
  );
}
