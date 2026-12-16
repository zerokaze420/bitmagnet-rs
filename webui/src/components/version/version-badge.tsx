import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/lib/graphql/api";

const DEFAULT_VERSION = "v-unknown";

export function VersionBadge() {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ["version"],
    queryFn: ({ signal }) => api.version(signal),
    staleTime: 1000 * 60 * 10,
    retry: false,
  });

  const version = data || DEFAULT_VERSION;
  const versionUnknown = !data;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted-foreground">
          {version}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {t("version.bitmagnet_version", {
          version: versionUnknown ? t("version.unknown") : version,
        })}
      </TooltipContent>
    </Tooltip>
  );
}
