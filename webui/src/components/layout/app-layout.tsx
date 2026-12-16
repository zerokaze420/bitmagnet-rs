import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Check,
  ExternalLink,
  Languages,
  LayoutDashboard,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Sun,
  UserCircle,
  UserCog,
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
import { ProgressBar } from "@/components/ui/progress";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { VersionBadge } from "@/components/version/version-badge";
import { LoginPage } from "@/features/auth/login-page";
import { useAuth } from "@/lib/auth/auth-context";
import {
  availableLanguages,
  setAppLanguage,
  type LanguageId,
} from "@/lib/i18n";
import { useTheme, type ThemePreference } from "@/lib/theme/theme-provider";
import { cn } from "@/lib/utils";

export function AppLayout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isTorrentsActive =
    pathname === "/" ||
    pathname === "/torrents" ||
    pathname.startsWith("/torrents/");
  const isDashboardActive =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  const handleSignOut = async () => {
    await auth.logout();
    await navigate({ to: "/torrents" });
  };

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-xs supports-[backdrop-filter]:bg-background/80">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
          {/* Brand */}
          <Link
            to="/torrents"
            className="flex items-center gap-2 font-semibold tracking-tight text-foreground hover:opacity-90"
          >
            <BrandLogo className="h-6 w-6 shrink-0" />
            <span className="hidden text-base sm:inline">bitmagnet-ng</span>
          </Link>
          <div className="hidden md:block">
            <VersionBadge />
          </div>

          {/* Primary Navigation */}
          {auth.canRead ? (
            <nav aria-label="Primary" className="ml-2 flex items-center gap-1">
              <Button
                asChild
                variant={isTorrentsActive ? "secondary" : "ghost"}
                size="sm"
                className={cn("gap-1.5", isTorrentsActive && "font-semibold")}
              >
                <Link to="/torrents">
                  <MagnetIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {t("routes.torrents")}
                  </span>
                </Link>
              </Button>
              <Button
                asChild
                variant={isDashboardActive ? "secondary" : "ghost"}
                size="sm"
                className={cn("gap-1.5", isDashboardActive && "font-semibold")}
              >
                <Link to="/dashboard">
                  <LayoutDashboard className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {t("routes.dashboard")}
                  </span>
                </Link>
              </Button>
            </nav>
          ) : null}

          <div className="flex-1" />

          {/* Right actions */}
          <div className="flex items-center gap-1">
            {auth.state.loaded && auth.canRead ? <HealthWidget /> : null}

            {/* Auth menu / Sign-in */}
            {auth.enabled ? (
              auth.authenticated && auth.displayName ? (
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={auth.displayName}
                        >
                          <UserCircle className="h-5 w-5" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>
                      {auth.displayName} (
                      {t(`auth.roles.${auth.state.role}`, {
                        defaultValue: auth.state.role,
                      })}
                      )
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>
                      {auth.displayName} (
                      {t(`auth.roles.${auth.state.role}`, {
                        defaultValue: auth.state.role,
                      })}
                      )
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

            {/* Theme selector */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("layout.change_theme")}
                    >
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
              <DropdownMenuContent align="end">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.value;
                  return (
                    <DropdownMenuItem
                      key={opt.value}
                      onSelect={() => setTheme(opt.value)}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="flex-1">{opt.label}</span>
                      {active ? <Check className="h-4 w-4" /> : null}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Language selector */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("layout.translate")}
                    >
                      <Languages className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{t("layout.translate")}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                align="end"
                className="max-h-80 overflow-y-auto"
              >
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

            {/* External links */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("layout.external_links")}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>{t("layout.external_links")}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <a
                    href="https://github.com/bitmagnet-ng/bitmagnet-ng"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("layout.bitmagnet_on_service", { service: "GitHub" })}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href="https://github.com/bitmagnet-ng/bitmagnet-ng/issues"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("layout.report_issue")}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href="https://bitmagnet-ng.github.io/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Documentation
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <a
                    href="https://github.com/bitmagnet-io/bitmagnet"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("layout.upstream_on_github")}
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!auth.state.loaded ? (
          <ProgressBar loading />
        ) : auth.requiresLogin ? (
          <LoginPage />
        ) : (
          children
        )}
      </main>
    </div>
  );
}
