import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/graphql/api";
import { getAuthLogoutEndpoint } from "@/lib/env";
import { getStoredAuthToken, setStoredAuthToken } from "@/lib/graphql/client";
import type * as generated from "@/lib/graphql/generated";

export type AuthState = {
  loaded: boolean;
  enabled: boolean;
  allowAnonymousRead: boolean;
  hasUsers: boolean;
  proxyEnabled: boolean;
  authenticated: boolean;
  authMethod: string;
  role: string;
  username: string;
  user?: generated.AuthUserFieldsFragment;
};

const defaultState: AuthState = {
  loaded: false,
  enabled: false,
  allowAnonymousRead: false,
  hasUsers: false,
  proxyEnabled: false,
  authenticated: false,
  authMethod: "disabled",
  role: "admin",
  username: "",
};

const failedRefreshState: AuthState = {
  loaded: true,
  enabled: true,
  allowAnonymousRead: false,
  hasUsers: true,
  proxyEnabled: false,
  authenticated: false,
  authMethod: "none",
  role: "",
  username: "",
};

export type AuthContextValue = {
  state: AuthState;
  enabled: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  isProxyAuth: boolean;
  displayName: string;
  canRead: boolean;
  requiresLogin: boolean;
  refresh: () => Promise<AuthState>;
  login: (username: string, password: string) => Promise<AuthState>;
  setupInitialAdmin: (username: string, password: string) => Promise<AuthState>;
  logout: () => Promise<AuthState>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(defaultState);

  const refresh = useCallback(async (): Promise<AuthState> => {
    try {
      const [st, me] = await Promise.all([api.authStatus(), api.authMe()]);
      const next: AuthState = {
        loaded: true,
        enabled: st.enabled,
        allowAnonymousRead: st.allowAnonymousRead,
        hasUsers: st.hasUsers,
        proxyEnabled: st.proxyEnabled,
        authenticated: me.authenticated,
        authMethod: me.authMethod,
        role: me.role,
        username: me.username,
        user: me.user ?? undefined,
      };
      if (next.enabled && !next.authenticated && getStoredAuthToken()) {
        setStoredAuthToken(null);
      }
      setState(next);
      return next;
    } catch {
      const fallback = { ...failedRefreshState };
      setState(fallback);
      return fallback;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [st, me] = await Promise.all([api.authStatus(), api.authMe()]);
        if (!active) return;
        const next: AuthState = {
          loaded: true,
          enabled: st.enabled,
          allowAnonymousRead: st.allowAnonymousRead,
          hasUsers: st.hasUsers,
          proxyEnabled: st.proxyEnabled,
          authenticated: me.authenticated,
          authMethod: me.authMethod,
          role: me.role,
          username: me.username,
          user: me.user ?? undefined,
        };
        if (next.enabled && !next.authenticated && getStoredAuthToken()) {
          setStoredAuthToken(null);
        }
        setState(next);
      } catch {
        if (!active) return;
        setState({ ...failedRefreshState });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<AuthState> => {
      const res = await api.authLogin(username, password);
      if (res.token) {
        setStoredAuthToken(res.token);
      }
      const next = await refresh();
      void queryClient.invalidateQueries();
      return next;
    },
    [queryClient, refresh],
  );

  const setupInitialAdmin = useCallback(
    async (username: string, password: string): Promise<AuthState> => {
      const res = await api.authSetupInitialAdmin(username, password);
      if (res.token) {
        setStoredAuthToken(res.token);
      }
      const next = await refresh();
      void queryClient.invalidateQueries();
      return next;
    },
    [queryClient, refresh],
  );

  const logout = useCallback(async (): Promise<AuthState> => {
    const token = getStoredAuthToken();
    setStoredAuthToken(null);
    queryClient.clear();
    if (token) {
      try {
        await fetch(getAuthLogoutEndpoint(), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } catch {
        // Ignore network errors and always clear local session state.
      }
    }
    return refresh();
  }, [queryClient, refresh]);

  const value = useMemo<AuthContextValue>(() => {
    const isAdmin =
      !state.enabled || (state.authenticated && state.role === "admin");
    const canRead =
      !state.enabled || state.authenticated || state.allowAnonymousRead;
    const requiresLogin = state.enabled && state.loaded && !canRead;
    return {
      state,
      enabled: state.enabled,
      authenticated: state.authenticated,
      isAdmin,
      isProxyAuth: state.authMethod === "proxy",
      displayName: state.username || state.user?.username || "",
      canRead,
      requiresLogin,
      refresh,
      login,
      setupInitialAdmin,
      logout,
    };
  }, [state, refresh, login, setupInitialAdmin, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
