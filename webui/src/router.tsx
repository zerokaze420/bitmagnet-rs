import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { AppLayout } from "@/components/layout/app-layout";
import { AccountPage } from "@/features/auth/account-page";
import { LoginPage } from "@/features/auth/login-page";
import { DashboardHomePage } from "@/features/dashboard/dashboard-home-page";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { FeedsDashboardPage } from "@/features/dashboard/feeds-dashboard-page";
import { QueuesAdminPage } from "@/features/dashboard/queues-admin-page";
import { QueuesJobsPage } from "@/features/dashboard/queues-jobs-page";
import { QueuesLayout } from "@/features/dashboard/queues-layout";
import { QueuesVisualizePage } from "@/features/dashboard/queues-visualize-page";
import { TorrentsMetricsPage } from "@/features/dashboard/torrents-metrics-page";
import { NotFoundPage } from "@/features/not-found/not-found-page";
import { TorrentPermalinkPage } from "@/features/torrents/torrent-permalink-page";
import { TorrentsSearchPage } from "@/features/torrents/torrents-search-page";
import { getRouterBasepath } from "@/lib/env";

const rootRoute = createRootRoute({
  component: () => (
    <AppLayout>
      <Outlet />
    </AppLayout>
  ),
  notFoundComponent: NotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/torrents" });
  },
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/account",
  component: AccountPage,
});

const torrentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/torrents",
  validateSearch: (search: Record<string, unknown>) => search,
  component: TorrentsSearchPage,
});

const torrentPermalinkRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/torrents/permalink/$infoHash",
  component: TorrentPermalinkPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dashboard",
  component: () => (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  ),
});

const dashboardIndexRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/",
  component: DashboardHomePage,
});

const dashboardTorrentsRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/torrents",
  component: TorrentsMetricsPage,
});

const dashboardFeedsRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/feeds",
  component: FeedsDashboardPage,
});

const dashboardQueuesRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/queues",
  component: () => (
    <QueuesLayout>
      <Outlet />
    </QueuesLayout>
  ),
});

const dashboardQueuesIndexRoute = createRoute({
  getParentRoute: () => dashboardQueuesRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/queues/visualize" });
  },
});

const dashboardQueuesVisualizeRoute = createRoute({
  getParentRoute: () => dashboardQueuesRoute,
  path: "/visualize",
  component: QueuesVisualizePage,
});

const dashboardQueuesJobsRoute = createRoute({
  getParentRoute: () => dashboardQueuesRoute,
  path: "/jobs",
  component: QueuesJobsPage,
});

const dashboardQueuesAdminRoute = createRoute({
  getParentRoute: () => dashboardQueuesRoute,
  path: "/admin",
  component: QueuesAdminPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  accountRoute,
  torrentsRoute,
  torrentPermalinkRoute,
  dashboardRoute.addChildren([
    dashboardIndexRoute,
    dashboardTorrentsRoute,
    dashboardFeedsRoute,
    dashboardQueuesRoute.addChildren([
      dashboardQueuesIndexRoute,
      dashboardQueuesVisualizeRoute,
      dashboardQueuesJobsRoute,
      dashboardQueuesAdminRoute,
    ]),
  ]),
]);

export const router = createRouter({
  routeTree,
  basepath: getRouterBasepath(),
  defaultNotFoundComponent: NotFoundPage,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
