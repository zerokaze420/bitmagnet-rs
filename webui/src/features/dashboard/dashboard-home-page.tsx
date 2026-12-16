import { LayoutDashboard } from "lucide-react";
import { useTranslation } from "react-i18next";
import { HealthCard } from "@/components/health/health-widget";
import { useDocumentTitle } from "@/components/layout/document-title";

export function DashboardHomePage() {
  const { t } = useTranslation();
  useDocumentTitle([t("routes.dashboard")]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center gap-2">
        <LayoutDashboard className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold tracking-tight">
          {t("routes.dashboard")}
        </h2>
      </div>
      <HealthCard />
    </div>
  );
}
