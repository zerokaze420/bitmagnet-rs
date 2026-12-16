import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { print } from "graphql";
import { getGraphqlEndpoint } from "../env";

export const AUTH_TOKEN_STORAGE_KEY = "bitmagnet.auth.token";

export class GraphQLRequestError extends Error {
  status?: number;
  errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;

  constructor(
    message: string,
    options?: {
      status?: number;
      errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
    },
  ) {
    super(message);
    this.name = "GraphQLRequestError";
    this.status = options?.status;
    this.errors = options?.errors;
  }
}

export function getStoredAuthToken(): string | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  try {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

type GraphQLResponse<TData> = {
  data?: TData;
  errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
};

export async function graphqlRequest<
  TData,
  TVariables extends Record<string, unknown> = Record<string, never>,
>(
  document: TypedDocumentNode<TData, TVariables>,
  variables?: TVariables,
  signal?: AbortSignal,
): Promise<TData> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const token = getStoredAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(getGraphqlEndpoint(), {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: print(document),
      variables: variables ?? {},
    }),
    signal,
  });

  let payload: GraphQLResponse<TData> | null = null;
  try {
    payload = (await response.json()) as GraphQLResponse<TData>;
  } catch {
    if (!response.ok) {
      throw new GraphQLRequestError(
        `HTTP ${response.status}: ${response.statusText}`,
        { status: response.status },
      );
    }
    throw new GraphQLRequestError("Invalid JSON response from GraphQL server", {
      status: response.status,
    });
  }

  if (payload.errors && payload.errors.length > 0) {
    const firstMessage = payload.errors[0]?.message || "GraphQL request failed";
    throw new GraphQLRequestError(firstMessage, {
      status: response.status,
      errors: payload.errors,
    });
  }

  if (!response.ok) {
    throw new GraphQLRequestError(
      `HTTP ${response.status}: ${response.statusText}`,
      { status: response.status },
    );
  }

  if (payload.data === undefined) {
    throw new GraphQLRequestError("Empty data returned from GraphQL server", {
      status: response.status,
    });
  }

  return payload.data;
}
