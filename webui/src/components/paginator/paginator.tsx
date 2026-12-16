import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatIntEstimate } from "@/lib/format";

export type PageChangeEvent = {
  page: number;
  pageSize: number;
};

type PaginatorProps = {
  page: number;
  pageSize: number;
  pageSizes?: number[];
  pageLength: number;
  totalLength?: number | null;
  totalIsEstimate?: boolean;
  hasNextPage?: boolean;
  showLastPage?: boolean;
  onPageChange: (event: PageChangeEvent) => void;
};

export function Paginator({
  page,
  pageSize,
  pageSizes = [10, 20, 50, 100],
  pageLength,
  totalLength,
  totalIsEstimate = false,
  hasNextPage,
  showLastPage = false,
  onPageChange,
}: PaginatorProps) {
  const { t, i18n } = useTranslation();

  const firstItemIndex = pageLength > 0 ? (page - 1) * pageSize + 1 : 0;
  const lastItemIndex = pageLength > 0 ? (page - 1) * pageSize + pageLength : 0;

  const actuallyHasNextPage =
    typeof hasNextPage === "boolean"
      ? hasNextPage
      : typeof totalLength === "number" && page * pageSize < totalLength;

  const pageCount =
    typeof totalLength === "number" && pageSize > 0
      ? Math.max(1, Math.ceil(totalLength / pageSize))
      : null;

  const numberFormatter = new Intl.NumberFormat(i18n.language);
  const firstFormatted = numberFormatter.format(firstItemIndex);
  const lastFormatted = numberFormatter.format(lastItemIndex);
  const totalFormatted =
    typeof totalLength === "number"
      ? formatIntEstimate(totalLength, i18n.language, totalIsEstimate)
      : null;

  const rangeText =
    pageLength === 0
      ? "0"
      : totalFormatted !== null
        ? t("paginator.x_to_y_of_z", {
            x: firstFormatted,
            y: lastFormatted,
            z: totalFormatted,
          })
        : t("paginator.x_to_y", {
            x: firstFormatted,
            y: lastFormatted,
          });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 text-sm">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>{t("paginator.items_per_page")}</span>
        <Select
          value={String(pageSize)}
          onValueChange={(val) =>
            onPageChange({ page: 1, pageSize: Number(val) })
          }
        >
          <SelectTrigger className="h-8 w-[76px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizes.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-muted-foreground tabular-nums">{rangeText}</span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={page <= 1}
            onClick={() => onPageChange({ page: 1, pageSize })}
            aria-label={t("paginator.first_page")}
            title={t("paginator.first_page")}
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={page <= 1}
            onClick={() =>
              onPageChange({ page: Math.max(1, page - 1), pageSize })
            }
            aria-label={t("paginator.previous_page")}
            title={t("paginator.previous_page")}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={!actuallyHasNextPage}
            onClick={() => onPageChange({ page: page + 1, pageSize })}
            aria-label={t("paginator.next_page")}
            title={t("paginator.next_page")}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {showLastPage ? (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={pageCount === null || page >= pageCount}
              onClick={() => {
                if (pageCount !== null) {
                  onPageChange({ page: pageCount, pageSize });
                }
              }}
              aria-label={t("paginator.last_page")}
              title={t("paginator.last_page")}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
