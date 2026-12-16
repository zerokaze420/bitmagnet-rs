import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, List, ListTodo, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const queueTabs = [
  {
    to: "/dashboard/queues/visualize" as const,
    labelKey: "routes.visualize",
    icon: Activity,
  },
  {
    to: "/dashboard/queues/jobs" as const,
    labelKey: "routes.jobs",
    icon: List,
  },
  {
    to: "/dashboard/queues/admin" as const,
    labelKey: "routes.admin",
    icon: Wrench,
  },
];

export function QueuesLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex items-center gap-2">
          <ListTodo className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold tracking-tight">
            {t("routes.queues")}
          </h2>
        </div>

        <nav className="flex items-center gap-1 rounded-md bg-muted p-1">
          {queueTabs.map((tab) => {
            const Icon = tab.icon;
            const active = pathname.replace(/\/+$/, "") === tab.to;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-sm font-medium transition-colors",
                  active
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{t(tab.labelKey)}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
