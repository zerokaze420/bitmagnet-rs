import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, ListTodo, PanelLeft, Rss, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MagnetIcon } from "@/components/icons/magnet-icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NavItem = {
  to:
    | "/dashboard"
    | "/dashboard/queues/visualize"
    | "/dashboard/torrents"
    | "/dashboard/feeds";
  matchPrefix: string;
  exact?: boolean;
  labelKey: string;
  icon: typeof LayoutDashboard | typeof MagnetIcon;
};

const navItems: NavItem[] = [
  {
    to: "/dashboard",
    matchPrefix: "/dashboard",
    exact: true,
    labelKey: "routes.home",
    icon: LayoutDashboard,
  },
  {
    to: "/dashboard/queues/visualize",
    matchPrefix: "/dashboard/queues",
    labelKey: "routes.queues",
    icon: ListTodo,
  },
  {
    to: "/dashboard/torrents",
    matchPrefix: "/dashboard/torrents",
    labelKey: "routes.torrents",
    icon: MagnetIcon,
  },
  {
    to: "/dashboard/feeds",
    matchPrefix: "/dashboard/feeds",
    labelKey: "routes.feeds",
    icon: Rss,
  },
];

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (item: NavItem) => {
    const clean = pathname.replace(/\/+$/, "");
    if (item.exact) {
      return clean === item.matchPrefix;
    }
    return (
      clean === item.matchPrefix || clean.startsWith(`${item.matchPrefix}/`)
    );
  };

  const renderLinks = (onNavigate?: () => void) => (
    <nav className="space-y-1" aria-label={t("routes.dashboard")}>
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
              active
                ? "bg-primary/10 font-semibold text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t(item.labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      {sidebarOpen ? (
        <aside className="hidden w-56 shrink-0 border-r bg-card/40 p-3 md:block">
          {renderLinks()}
        </aside>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r bg-background p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">
                {t("routes.dashboard")}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {renderLinks(() => setMobileOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="min-w-0 flex-1 p-4 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="hidden md:inline-flex"
            onClick={() => setSidebarOpen((o) => !o)}
            title={t("torrents.toggle_drawer")}
            aria-label={t("torrents.toggle_drawer")}
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setMobileOpen(true)}
            title={t("torrents.toggle_drawer")}
            aria-label={t("torrents.toggle_drawer")}
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
