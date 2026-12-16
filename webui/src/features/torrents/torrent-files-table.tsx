import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Paginator } from "@/components/paginator/paginator";
import { ProgressBar } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatFilesize } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";

export function TorrentFilesTable({
  torrent,
}: {
  torrent: generated.TorrentFragment;
}) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const isSingle = torrent.filesStatus === "single";

  const query = useQuery({
    queryKey: ["torrentFiles", torrent.infoHash, page, limit],
    queryFn: ({ signal }) =>
      api.torrentFiles(
        {
          input: {
            infoHashes: [torrent.infoHash],
            limit,
            page,
            totalCount: true,
            hasNextPage: false,
          },
        },
        signal,
      ),
    enabled: !isSingle && torrent.filesStatus !== "no_info",
  });

  if (torrent.filesStatus === "no_info") {
    return (
      <p className="py-3 text-sm text-muted-foreground">
        {t("torrents.files_no_info")}
      </p>
    );
  }

  const items: generated.TorrentFileFragment[] = isSingle
    ? [
        {
          infoHash: torrent.infoHash,
          index: 0,
          path: torrent.name,
          size: torrent.size,
          fileType: torrent.fileType ?? null,
          createdAt: torrent.createdAt,
          updatedAt: torrent.updatedAt,
        },
      ]
    : (query.data?.items ?? []);

  const totalCount = isSingle ? 1 : (query.data?.totalCount ?? 0);

  return (
    <div className="space-y-2">
      <ProgressBar loading={query.isFetching} />

      {torrent.filesStatus === "over_threshold" && totalCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("torrents.showing_x_of_y_files", {
            x: totalCount,
            y: torrent.filesCount ?? "?",
          })}
        </p>
      ) : null}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">{t("torrents.file_index")}</TableHead>
              <TableHead>{t("torrents.file_path")}</TableHead>
              <TableHead className="w-28">{t("torrents.file_type")}</TableHead>
              <TableHead className="w-28 text-right">
                {t("torrents.file_size")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((file) => (
              <TableRow key={`${file.index}-${file.path}`}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {file.index}
                </TableCell>
                <TableCell className="break-all font-mono text-xs">
                  {file.path}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {t(`file_types.${file.fileType ?? "unknown"}`)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>{formatFilesize(file.size, i18n.language, 2)}</span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {formatFilesize(file.size, i18n.language, 10)}
                    </TooltipContent>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalCount > 10 ? (
        <Paginator
          page={page}
          pageSize={limit}
          pageLength={items.length}
          totalLength={totalCount}
          totalIsEstimate={false}
          showLastPage
          onPageChange={({ page: nextPage, pageSize }) => {
            setPage(nextPage);
            setLimit(pageSize);
          }}
        />
      ) : null}
    </div>
  );
}
