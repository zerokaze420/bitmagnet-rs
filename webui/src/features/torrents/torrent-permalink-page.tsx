import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { MagnetIcon } from "@/components/icons/magnet-icon";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NotFoundPage } from "@/features/not-found/not-found-page";
import { api } from "@/lib/graphql/api";
import { getContentTypeInfo } from "./content-types";
import { TorrentChips } from "./torrent-chips";
import { TorrentContent } from "./torrent-content";

const infoHashRegex = /^[0-9a-f]{40}$/;

export function TorrentPermalinkPage() {
  const { t } = useTranslation();
  const { infoHash } = useParams({ strict: false }) as { infoHash?: string };

  const isValidHash = Boolean(infoHash && infoHashRegex.test(infoHash));

  const query = useQuery({
    queryKey: ["torrentPermalink", infoHash],
    queryFn: ({ signal }) =>
      api.torrentContentSearch(
        {
          input: {
            infoHashes: infoHash ? [infoHash] : [],
            cached: false,
          },
        },
        signal,
      ),
    enabled: isValidHash,
  });

  const item = query.data?.items[0];

  useDocumentTitle([item?.title, t("torrents.permalink")]);

  if (!isValidHash) {
    return <NotFoundPage />;
  }

  if (query.isPending) {
    return <ProgressBar loading />;
  }

  if (!item) {
    return <NotFoundPage />;
  }

  const ctInfo = getContentTypeInfo(item.contentType);
  const Icon = ctInfo.icon;

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="mt-1 shrink-0 text-muted-foreground">
                    <Icon className="h-5 w-5" />
                  </span>
                </TooltipTrigger>
                <TooltipContent>{t(ctInfo.singularKey)}</TooltipContent>
              </Tooltip>
              <div className="min-w-0">
                <CardTitle className="break-words text-lg leading-snug">
                  {item.torrent.name}
                </CardTitle>
                <TorrentChips torrentContent={item} />
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                >
                  <a
                    href={item.torrent.magnetUri}
                    aria-label={t("torrents.magnet")}
                  >
                    <MagnetIcon className="h-4 w-4 text-primary" />
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("torrents.magnet")}</TooltipContent>
            </Tooltip>
          </div>
        </CardHeader>
        <CardContent>
          <TorrentContent
            torrentContent={item}
            showHeading={false}
            showSize
            showPublished
            showPeers
            onUpdated={() => void query.refetch()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
