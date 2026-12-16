const getDocumentBaseUri = (): string => {
  if (typeof document !== "undefined" && document.baseURI) {
    return document.baseURI;
  }
  if (typeof window !== "undefined" && window.location?.href) {
    return window.location.href;
  }
  return "http://localhost:3333/webui/";
};

export const getGraphqlEndpoint = (): string => {
  if (import.meta.env.DEV) {
    return "/graphql";
  }
  return new URL("../graphql", getDocumentBaseUri()).toString();
};

export const getAuthLogoutEndpoint = (): string => {
  if (import.meta.env.DEV) {
    return "/auth/logout";
  }
  return new URL("../auth/logout", getDocumentBaseUri()).toString();
};

export const getFeedsBaseUrl = (): string => {
  if (import.meta.env.DEV) {
    return "http://localhost:3333/feeds/";
  }
  return new URL("../feeds/", getDocumentBaseUri()).toString();
};

export const getRouterBasepath = (): string => {
  if (typeof document === "undefined") {
    return "/";
  }
  const baseEl = document.querySelector("base");
  if (!baseEl) {
    return "/";
  }
  try {
    const baseUrl = new URL(
      baseEl.getAttribute("href") ?? "/webui/",
      window.location.origin,
    );
    const pathname = baseUrl.pathname.replace(/\/+$/, "");
    if (!pathname) {
      return "/";
    }
    if (import.meta.env.DEV && !window.location.pathname.startsWith(pathname)) {
      return "/";
    }
    return pathname;
  } catch {
    return "/";
  }
};

export const getAuthProvidersEndpoint = (): string => {
  if (import.meta.env.DEV) {
    return "/auth/providers";
  }
  return new URL("../auth/providers", getDocumentBaseUri()).toString();
};

export const getOidcLoginEndpoint = (): string => {
  if (import.meta.env.DEV) {
    return "/auth/oidc/login";
  }
  return new URL("../auth/oidc/login", getDocumentBaseUri()).toString();
};
