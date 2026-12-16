import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Languages,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Sun,
  UserCircle,
  UserCog,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { HealthWidget } from "@/components/health/health-widget";
import { BrandLogo } from "@/components/icons/brand-logo";
import { MagnetIcon } from "@/components/icons/magnet-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { VersionBadge } from "@/components/version/version-badge";
import { LoginPage } from "@/features/auth/login-page";

import { useAuth } from "@/lib/auth/auth-context";
import { availableLanguages, setAppLanguage, type LanguageId } from "@/lib/i18n";
import { useTheme, type ThemePreference } from "@/lib/theme/theme-provider";
import { cn } from "@/lib/utils";

export function AppLayout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isTorrentsActive =
    pathname === "/" ||
    pathname === "/torrents" ||
    pathname.startsWith("/torrents/");
  const isDashboardActive =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleSignOut = async () => {
    await auth.logout();
    await navigate({ to: "/torrents" });
  };

  if (auth.requiresLogin && pathname !== "/login") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <div className="w-full max-w-md">
          <LoginPage />
        </div>
      </div>
    );
  }

  const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2 px-3">
        <Link
          to="/torrents"
          className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-foreground"
        >
          <BrandLogo className="h-7 w-7 shrink-0" />
          {!collapsed ? (
            <span className="truncate text-[15px]">bitmagnet-rs</span>
          ) : null}
        </Link>
        <div className="flex-1" />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="hidden md:inline-flex"
          onClick={() => setCollapsed((v) => !v)}
          aria-label="Toggle navigation"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {auth.canRead ? (
        <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
          {!collapsed ? (
            <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {t("routes.torrents")}
            </p>
          ) : null}
          <Link
            to="/torrents"
            className="app-sidebar-link"
            data-active={isTorrentsActive ? "true" : "false"}
            title={t("routes.torrents")}
          >
            <MagnetIcon className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>{t("routes.torrents")}</span> : null}
          </Link>
          <Link
            to="/dashboard"
            className="app-sidebar-link"
            data-active={isDashboardActive ? "true" : "false"}
            title={t("routes.dashboard")}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>{t("routes.dashboard")}</span> : null}
          </Link>
        </nav>
      ) : (
        <div className="flex-1" />
      )}

      <div className="space-y-2 border-t px-2 py-3">
        <div className={cn("flex items-center gap-1", collapsed ? "flex-col" : "flex-wrap")}>
          {auth.state.loaded && auth.canRead ? (
            <HealthWidget />
          ) : null}

          {auth.enabled ? (
            auth.authenticated && auth.displayName ? (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={auth.displayName}>
                        <UserCircle className="h-5 w-5" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>
                    {auth.displayName} ({t(`auth.roles.${auth.state.role}`, { defaultValue: auth.state.role })})
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>
                    {auth.displayName} ({t(`auth.roles.${auth.state.role}`, { defaultValue: auth.state.role })})
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/account">
                      <UserCog className="h-4 w-4" />
                      <span>{t("auth.account_title")}</span>
                    </Link>
                  </DropdownMenuItem>
                  {!auth.isProxyAuth ? (
                    <DropdownMenuItem onSelect={handleSignOut}>
                      <LogOut className="h-4 w-4" />
                      <span>{t("auth.sign_out")}</span>
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : auth.canRead ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon">
                    <Link to="/login" aria-label={t("auth.sign_in_btn")}>
                      <LogIn className="h-5 w-5" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("auth.sign_in_btn")}</TooltipContent>
              </Tooltip>
            ) : null
          ) : null}

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={t("layout.change_theme")}>
                    {theme === "dark" ? (
                      <Moon className="h-4 w-4" />
                    ) : theme === "light" ? (
                      <Sun className="h-4 w-4" />
                    ) : (
                      <Monitor className="h-4 w-4" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("layout.change_theme")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <DropdownMenuItem key={opt.value} onSelect={() => setTheme(opt.value)}>
                    <Icon className="h-4 w-4" />
                    <span className="flex-1">{opt.label}</span>
                    {active ? <Check className="h-4 w-4" /> : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={t("layout.translate")}>
                    <Languages className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("layout.translate")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
              {availableLanguages.map((lang) => {
                const active = i18n.language === lang.id;
                return (
                  <DropdownMenuItem
                    key={lang.id}
                    onSelect={() => setAppLanguage(lang.id as LanguageId)}
                  >
                    <span className="flex-1">{lang.label}</span>
                    {active ? <Check className="h-4 w-4" /> : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={t("layout.external_links")}>
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("layout.external_links")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="start">
              <DropdownMenuItem asChild>
                <a href="https://github.com/zerokaze420/bitmagnet-rs" target="_blank" rel="noopener noreferrer">
                  {t("layout.bitmagnet_on_service", { service: "GitHub" })}
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="https://github.com/zerokaze420/bitmagnet-rs/issues" target="_blank" rel="noopener noreferrer">
                  {t("layout.report_issue")}
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href="https://github.com/bitmagnet-ng/bitmagnet-ng" target="_blank" rel="noopener noreferrer">
                  {t("layout.upstream_on_github")}
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {!collapsed ? (
          <div className="flex items-center gap-2 px-2 pt-1">
            <VersionBadge />
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r bg-background transition-[width] duration-200 md:block",
          collapsed ? "w-16" : "w-56",
        )}
      >
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 border-r bg-background shadow-xl">{sidebar}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 items-center gap-2 border-b px-3 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <BrandLogo className="h-6 w-6" />
          <span className="text-sm font-semibold">bitmagnet-rs</span>
          <div className="flex-1" />
          {auth.state.loaded && auth.canRead ? <HealthWidget /> : null}
        </div>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
