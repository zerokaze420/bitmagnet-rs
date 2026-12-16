import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { lazy, Suspense, type ComponentType } from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { QueuesLayout } from "@/features/dashboard/queues-layout";
import { NotFoundPage } from "@/features/not-found/not-found-page";
import { getRouterBasepath } from "@/lib/env";

function lazyPage(loader: () => Promise<{ default: ComponentType }>) {
  const Component = lazy(loader);
  return function LazyPage() {
    return (
      <Suspense
        fallback={
          <div className="p-6 text-sm text-muted-foreground">Loading...</div>
        }
      >
        <Component />
      </Suspense>
    );
  };
}

const AccountPage = lazyPage(() =>
  import("@/features/auth/account-page").then((m) => ({ default: m.AccountPage })),
);
const LoginPage = lazyPage(() =>
  import("@/features/auth/login-page").then((m) => ({ default: m.LoginPage })),
);
const DashboardHomePage = lazyPage(() =>
  import("@/features/dashboard/dashboard-home-page").then((m) => ({ default: m.DashboardHomePage })),
);
const FeedsDashboardPage = lazyPage(() =>
  import("@/features/dashboard/feeds-dashboard-page").then((m) => ({ default: m.FeedsDashboardPage })),
);
const QueuesAdminPage = lazyPage(() =>
  import("@/features/dashboard/queues-admin-page").then((m) => ({ default: m.QueuesAdminPage })),
);
const QueuesJobsPage = lazyPage(() =>
  import("@/features/dashboard/queues-jobs-page").then((m) => ({ default: m.QueuesJobsPage })),
);
const QueuesVisualizePage = lazyPage(() =>
  import("@/features/dashboard/queues-visualize-page").then((m) => ({ default: m.QueuesVisualizePage })),
);
const TorrentsMetricsPage = lazyPage(() =>
  import("@/features/dashboard/torrents-metrics-page").then((m) => ({ default: m.TorrentsMetricsPage })),
);
const TorrentPermalinkPage = lazyPage(() =>
  import("@/features/torrents/torrent-permalink-page").then((m) => ({ default: m.TorrentPermalinkPage })),
);
const TorrentsSearchPage = lazyPage(() =>
  import("@/features/torrents/torrents-search-page").then((m) => ({ default: m.TorrentsSearchPage })),
);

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
