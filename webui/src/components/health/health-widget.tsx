import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  HealthStatusIcon,
  HealthSummary,
  useHealthStatus,
} from "./health-summary";

export function HealthWidget() {
  const { t } = useTranslation();
  const health = useHealthStatus();
  const [open, setOpen] = useState(false);

  const labelStatus = health.errorMessage ? "down" : health.status;
  const tooltipText = t("health.bitmagnet_is_status", {
    status: t(`health.statuses.${health.status}`),
  });
  const dialogStatusText = t("health.bitmagnet_is_status", {
    status: t(`health.statuses.${labelStatus}`),
  });

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(true)}
            aria-label={tooltipText}
          >
            <HealthStatusIcon status={health.status} className="h-5 w-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tooltipText}</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HealthStatusIcon status={health.status} className="h-5 w-5" />
              <span>
                {t("health.summary")}: {dialogStatusText}
              </span>
            </DialogTitle>
          </DialogHeader>
          <HealthSummary health={health} />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t("general.dismiss")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function HealthCard() {
  const { t } = useTranslation();
  const health = useHealthStatus();
  const labelStatus = health.errorMessage ? "down" : health.status;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <HealthStatusIcon status={health.status} className="h-5 w-5" />
          <span>
            {t("health.bitmagnet_is_status", {
              status: t(`health.statuses.${labelStatus}`),
            })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <HealthSummary health={health} />
      </CardContent>
    </Card>
  );
}
